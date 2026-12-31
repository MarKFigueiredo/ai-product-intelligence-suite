import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).parents[1]))

import multi_provider as mp  # noqa: E402
from evaluate_llm import request_payload  # noqa: E402


FIXTURE = {"id": "test", "source": [{"id": "P1", "text": "Validate invoice date."}], "gold": ["private-reference"]}
RESULT = {"candidates": [{"claim": "Validate invoice date.", "paragraph": "P1", "quote": "Validate invoice date."}]}


def response(provider, payload=RESULT):
    if provider == "openai":
        return {"status": "completed", "model": "snapshot", "usage": {"input_tokens": 8, "output_tokens": 4, "total_tokens": 12},
                "output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps(payload)}]}]}
    if provider == "anthropic":
        return {"stop_reason": "tool_use", "model": "claude-snapshot", "usage": {"input_tokens": 8, "output_tokens": 4},
                "content": [{"type": "tool_use", "name": "obligation_candidates", "input": payload}]}
    return {"modelVersion": "gemini-snapshot", "usageMetadata": {"promptTokenCount": 8, "candidatesTokenCount": 4, "totalTokenCount": 12},
            "candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps(payload)}]}}]}


def opener_for(payload):
    resp = Mock()
    resp.__enter__ = Mock(return_value=resp)
    resp.__exit__ = Mock(return_value=False)
    resp.read.return_value = json.dumps(payload).encode()
    return Mock(return_value=resp)


class ProviderTests(unittest.TestCase):
    def test_all_provider_contracts(self):
        for provider in mp.KEY_NAMES:
            with self.subTest(provider=provider):
                spec = provider + ":model"
                opener = opener_for(response(provider))
                client = mp.Client([spec], {provider: "secret-key"}, 1, opener)
                result = client.extract(spec, FIXTURE, "digest")
                req = opener.call_args.args[0]
                body = json.loads(req.data)
                self.assertEqual(result["candidates"], RESULT["candidates"])
                self.assertEqual(result["provider"], provider)
                self.assertNotIn("private-reference", json.dumps(body))
                self.assertNotIn("secret-key", json.dumps(body))
                self.assertNotIn("secret-key", json.dumps(client.summary()))
                self.assertEqual(result["usage"]["input_tokens"], 8)
                self.assertEqual(client.summary()["captured"], 1)
                if provider == "openai":
                    self.assertFalse(body["store"])
                    self.assertEqual(req.full_url, "https://api.openai.com/v1/responses")
                elif provider == "anthropic":
                    self.assertEqual(body["tool_choice"]["name"], "obligation_candidates")
                    self.assertTrue(body["tools"][0]["strict"])
                    self.assertNotIn("total_tokens", result["usage"])
                else:
                    self.assertIn("responseJsonSchema", body["generationConfig"])
                    self.assertNotIn("secret-key", req.full_url)
                with self.assertRaises(mp.ProviderError):
                    client.extract(spec, FIXTURE, "digest")
                self.assertEqual(opener.call_count, 1)

    def test_refusal_and_truncation(self):
        specimens = [("openai", {"status": "incomplete"}), ("anthropic", {"stop_reason": "max_tokens"}),
                     ("google", {"candidates": [{"finishReason": "SAFETY"}]})]
        for provider, payload in specimens:
            spec = provider + ":model"
            client = mp.Client([spec], {provider: "secret-key"}, 1, opener_for(payload))
            with self.assertRaises(mp.ProviderError):
                client.extract(spec, FIXTURE, "digest")
            self.assertEqual(client.events[0]["status"], "failed")
            self.assertEqual(client.events[0]["failure"], "incomplete_or_refused")

    def test_invalid_lineage_records_failed_stage(self):
        spec = "anthropic:model"
        rows = {"rows": [{"obligation_id": "O001", "paragraph": "P1", "quote": "changed",
                          "text": "draft", "finding": "proposal"}]}
        res = response("anthropic", rows)
        res["content"][0]["name"] = "agent_rows"
        client = mp.Client([spec], {"anthropic": "secret-key"}, 1, opener_for(res))
        o = [{"id": "O001", **RESULT["candidates"][0]}]
        with self.assertRaises(mp.ProviderError):
            client.agent(spec, None, "requirements", FIXTURE["source"], o, {})
        self.assertEqual(client.events[0]["status"], "failed")

    def test_fail_closed_credentials_and_endpoint(self):
        for invalid in ("unknown:model", "google:../../bad", "google:model?key=abc", "openai:"):
            with self.assertRaises(ValueError):
                mp.split_model(invalid)
        with self.assertRaises(ValueError):
            mp.Client(["google:model"], {}, 1)
        with self.assertRaises(mp.ProviderError):
            mp.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.com/")
        req = mp.build_request("google:model", "secret", request_payload("model", FIXTURE))
        self.assertEqual(req.full_url, "https://generativelanguage.googleapis.com/v1beta/models/model:generateContent")

    def test_real_mixed_agent_contract_with_mocked_transport(self):
        specs = {"extract": "openai:model", "requirements": "anthropic:model",
                 "qa": "google:model", "challenger": "openai:other"}
        from agent_pipeline import orchestrate
        from evaluate_llm import BENCHMARK
        paragraph = json.loads(BENCHMARK.read_bytes())["source"][0]
        extraction = {"candidates": [{"claim": paragraph["text"], "paragraph": paragraph["id"], "quote": paragraph["text"]}]}
        responses = [response("openai", extraction)]
        for role, provider in (("requirements", "anthropic"), ("qa", "google"), ("challenger", "openai")):
            payload = {"rows": [{"obligation_id": "O001", "paragraph": paragraph["id"], "quote": paragraph["text"],
                                 "text": "mocked proposal", "finding": "concern" if role == "challenger" else "proposal"}]}
            r = response(provider, payload)
            if provider == "anthropic":
                r["content"][0]["name"] = "agent_rows"
            responses.append(r)
        responses_iter = iter(responses)
        def mock_open(req, timeout):
            return opener_for(next(responses_iter))(req, timeout=timeout)
        client = mp.Client(specs.values(), {p: "test-key" for p in mp.KEY_NAMES}, 4, mock_open)
        result = orchestrate(specs, None, client.fixed_extract, client.agent)
        self.assertEqual(len(result["stages"]), 3)
        self.assertEqual(result["status"], "blocked_findings_require_review")
        self.assertFalse(result["release_authorized"])
        self.assertEqual(client.summary()["captured"], 4)


if __name__ == "__main__":
    unittest.main()
