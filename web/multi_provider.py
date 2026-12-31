"""Opt-in cross-provider evaluation of fixed fictional fixtures.

No browser keys, arbitrary endpoints, user documents, tool execution, retries,
or automatic fallback. Providers can have different data retention terms.
"""
import argparse
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

from agent_pipeline import ROLES, orchestrate, role_payload, verify_rows
from evaluate_llm import BENCHMARK, parse_response, request_payload
from prompt_registry import registry
from run_corpus import capture
from synthetic_corpus import VERSION

ADAPTER_VERSION = "1.0.0"
KEY_NAMES = {"openai": "OPENAI_API_KEY", "anthropic": "ANTHROPIC_API_KEY", "google": "GEMINI_API_KEY"}
TOKEN_FIELDS = {"input_tokens", "output_tokens", "total_tokens", "cache_read_input_tokens",
                "cache_creation_input_tokens", "cached_input_tokens", "reasoning_tokens"}


class ProviderError(ValueError):
    """Sanitized failure; never includes response bodies or credentials."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ProviderError("redirect_blocked")


def split_model(spec):
    provider, sep, model = spec.partition(":")
    if not sep or provider not in KEY_NAMES or len(spec) > 150 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]*", model):
        raise ValueError("Use provider:model with an available model ID.")
    return provider, model


def digest(obj):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def build_request(spec, key, canonical):
    provider, model = split_model(spec)
    system = canonical["input"][0]["content"]
    user = canonical["input"][1]["content"]
    fmt = canonical["text"]["format"]
    cap = canonical["max_output_tokens"]
    headers = {"Content-Type": "application/json"}
    if provider == "openai":
        url = "https://api.openai.com/v1/responses"
        headers["Authorization"] = "Bearer " + key
        body = {**canonical, "model": model}
    elif provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers.update({"x-api-key": key, "anthropic-version": "2023-06-01"})
        # The tool is only a structured response envelope. It is never executed.
        body = {"model": model, "max_tokens": cap, "system": system,
                "messages": [{"role": "user", "content": user}],
                "tools": [{"name": fmt["name"], "description": "Return structured candidate data; no external action.",
                           "input_schema": fmt["schema"], "strict": True}],
                "tool_choice": {"type": "tool", "name": fmt["name"], "disable_parallel_tool_use": True}}
    else:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        headers["x-goog-api-key"] = key
        body = {"systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": user}]}],
                "generationConfig": {"maxOutputTokens": cap, "candidateCount": 1,
                                     "responseMimeType": "application/json", "responseJsonSchema": fmt["schema"]}}
    return urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method="POST")


def counts(obj, mapping):
    if not isinstance(obj, dict):
        return {}
    return {out: obj[src] for src, out in mapping.items() if src in obj and type(obj[src]) is int and obj[src] >= 0}


def normalize(provider, response, name):
    """Normalize successful structured output; reject refusal/truncation/ambiguity."""
    if not isinstance(response, dict):
        raise ProviderError("invalid_response")
    if provider == "openai":
        if response.get("status") != "completed":
            raise ProviderError("incomplete_or_refused")
        blocks = [b for i in response.get("output", []) if i.get("type") == "message" for b in i.get("content", [])]
        if any(b.get("type") == "refusal" for b in blocks):
            raise ProviderError("refused")
        texts = [b.get("text") for b in blocks if b.get("type") == "output_text"]
        version = response.get("model")
        usage = counts(response.get("usage"), {k: k for k in ("input_tokens", "output_tokens", "total_tokens")})
        u = response.get("usage") or {}
        usage.update(counts(u.get("input_tokens_details"), {"cached_tokens": "cached_input_tokens"}))
        usage.update(counts(u.get("output_tokens_details"), {"reasoning_tokens": "reasoning_tokens"}))
    elif provider == "anthropic":
        if response.get("stop_reason") != "tool_use":
            raise ProviderError("incomplete_or_refused")
        blocks = [b for b in response.get("content", []) if b.get("type") == "tool_use"]
        if len(blocks) != 1 or blocks[0].get("name") != name or not isinstance(blocks[0].get("input"), dict):
            raise ProviderError("invalid_tool_envelope")
        texts = [json.dumps(blocks[0]["input"])]
        version = response.get("model")
        usage = counts(response.get("usage"), {k: k for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")})
        # Do not synthesize a total: cache token accounting differs by provider.
    else:
        candidates = response.get("candidates", [])
        if response.get("promptFeedback", {}).get("blockReason") or len(candidates) != 1 or candidates[0].get("finishReason") != "STOP":
            raise ProviderError("incomplete_or_refused")
        parts = candidates[0].get("content", {}).get("parts", [])
        texts = [p.get("text") for p in parts if not p.get("thought")]
        if not texts or any(not isinstance(t, str) for t in texts):
            raise ProviderError("invalid_response")
        texts = ["".join(texts)]
        version = response.get("modelVersion")
        usage = counts(response.get("usageMetadata"), {"promptTokenCount": "input_tokens",
                       "candidatesTokenCount": "output_tokens", "totalTokenCount": "total_tokens",
                       "cachedContentTokenCount": "cached_input_tokens", "thoughtsTokenCount": "reasoning_tokens"})
    if not isinstance(version, str) or not version.strip() or len(version) > 150:
        raise ProviderError("missing_model_version")
    if len(texts) != 1 or not isinstance(texts[0], str):
        raise ProviderError("ambiguous_output")
    try:
        payload = json.loads(texts[0])
    except (ValueError, TypeError):
        raise ProviderError("invalid_json") from None
    if not isinstance(payload, dict):
        raise ProviderError("invalid_schema")
    return payload, version, usage


class Client:
    def __init__(self, specs, keys, max_calls, opener=None):
        self.keys = keys
        self.allowed = set(specs)
        self.max_calls = max_calls
        self.events = []
        self.opener = opener or urllib.request.build_opener(NoRedirect()).open
        if not 1 <= max_calls <= 300:
            raise ValueError("Call budget must be 1–300.")
        for spec in self.allowed:
            provider, _ = split_model(spec)
            if not isinstance(keys.get(provider), str) or not keys[provider].strip():
                raise ValueError("Missing selected provider credentials.")

    def invoke(self, spec, role, canonical, validate):
        if spec not in self.allowed or len(self.events) >= self.max_calls:
            raise ProviderError("call_budget_or_model_not_authorized")
        provider, _ = split_model(spec)
        event = {"sequence": len(self.events) + 1, "provider": provider, "model": spec, "role": role,
                 "adapter": ADAPTER_VERSION, "request_sha256": digest(canonical),
                 "prompt_sha256": registry()[role]["sha256"]}
        self.events.append(event)
        start = time.monotonic()
        try:
            request = build_request(spec, self.keys[provider], canonical)
            with self.opener(request, timeout=120) as resp:
                data = resp.read(1_000_001)
            if len(data) > 1_000_000:
                raise ProviderError("response_too_large")
            payload, version, usage = normalize(provider, json.loads(data), canonical["text"]["format"]["name"])
            event.update(version=version, usage=usage, output_sha256=digest(payload))
            result = validate(payload, version, usage)
            event["status"] = "captured"
            return result
        except urllib.error.HTTPError as exc:
            event.update(status="failed", failure="http_error", http_status=exc.code)
            raise ProviderError("http_error") from None
        except ProviderError as exc:
            event.update(status="failed", failure=str(exc))
            raise
        except (ValueError, TypeError, KeyError, AttributeError, OSError):
            event.update(status="failed", failure="invalid_or_unavailable")
            raise ProviderError("invalid_or_unavailable") from None
        finally:
            event["latency_ms"] = max(0, round((time.monotonic() - start) * 1000))

    def extract(self, spec, fixture, sha):
        canonical = request_payload(spec, fixture)
        def validate(payload, version, usage):
            if set(payload) != {"candidates"}:
                raise ProviderError("invalid_schema")
            normalized = {"status": "completed", "model": version, "usage": usage,
                          "output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps(payload)}]}]}
            result = parse_response(normalized, spec, fixture, sha, 0)
            result.update(provider=split_model(spec)[0], usage=usage, request_sha256=digest(canonical))
            return result
        result = self.invoke(spec, "extract", canonical, validate)
        result["latency_ms"] = self.events[-1]["latency_ms"]
        return result

    def fixed_extract(self, spec, unused_key):
        raw = BENCHMARK.read_bytes()
        return self.extract(spec, json.loads(raw), hashlib.sha256(raw).hexdigest())

    def corpus_extract(self, spec, unused_key, case):
        fixture = {"id": VERSION + ":" + case["id"], "source": case["source"]}
        return self.extract(spec, fixture, digest(fixture))

    def agent(self, spec, unused_key, role, source, obligations, prior):
        canonical = role_payload(spec, role, source, obligations, prior)
        def validate(payload, version, usage):
            if set(payload) != {"rows"}:
                raise ProviderError("invalid_schema")
            result = {"role": role, "provider": split_model(spec)[0], "model": spec, "version": version,
                      "usage": usage, "rows": payload["rows"], "request_sha256": digest(canonical)}
            verify_rows(role, obligations, result)
            return result
        result = self.invoke(spec, role, canonical, validate)
        result["latency_ms"] = self.events[-1]["latency_ms"]
        return result

    def summary(self):
        # No cross-provider total token or monetary estimate: token definitions differ.
        return {"adapter": ADAPTER_VERSION, "call_budget": self.max_calls, "attempted": len(self.events),
                "captured": sum(e.get("status") == "captured" for e in self.events), "events": self.events}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="task", required=True)
    a = sub.add_parser("agents")
    for role in ("extract", *ROLES):
        a.add_argument(f"--{role}-model", required=True)
    a.add_argument("--output", type=Path, required=True)
    c = sub.add_parser("corpus")
    c.add_argument("--models", nargs="+", required=True)
    c.add_argument("--limit", type=int, default=10)
    c.add_argument("--seed", type=int, default=20261231)
    c.add_argument("--max-calls", type=int, required=True)
    c.add_argument("--output-dir", type=Path, required=True)
    for p in (a, c):
        p.add_argument("--send-fictional-benchmark", action="store_true")
    args = parser.parse_args()
    if not args.send_fictional_benchmark:
        parser.error("Explicit consent required to send fictional content to selected providers and incur API charges.")
    keys = {p: os.environ.get(k, "") for p, k in KEY_NAMES.items()}
    try:
        if args.task == "agents":
            models = {r: getattr(args, f"{r}_model") for r in ("extract", *ROLES)}
            client = Client(models.values(), keys, 4)
            if args.output.exists():
                raise ValueError("Output must be new.")
            try:
                result = orchestrate(models, None, client.fixed_extract, client.agent)
            except ProviderError:
                result = {"status": "blocked_extraction_failure", "release_authorized": False}
            result["telemetry"] = client.summary()
            with args.output.open("x", encoding="utf-8") as file:
                json.dump(result, file, indent=2, ensure_ascii=False)
                file.write("\n")
            failed = result["status"].startswith("blocked")
        else:
            client = Client(args.models, keys, args.max_calls)
            result = capture(args.models, args.limit, args.seed, args.max_calls, args.output_dir, None, client.corpus_extract)
            with (args.output_dir / "telemetry.json").open("x", encoding="utf-8") as file:
                json.dump(client.summary(), file, indent=2)
                file.write("\n")
            failed = client.summary()["captured"] != result["requested_calls"]
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Could not complete: {type(exc).__name__}. Check model IDs, credentials, budget and output path.\n")
    print(f"Captured {client.summary()['captured']}/{client.summary()['attempted']} attempted calls; human review required.")
    if failed:
        parser.exit(1, "Blocked or incomplete; diagnostic results saved.\n")


if __name__ == "__main__":
    main()
