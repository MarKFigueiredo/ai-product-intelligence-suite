"""Capture real model responses for the synthetic 100-case suite, opt-in and bounded."""
import argparse
import hashlib
import json
import os
import random
import time
import urllib.error
import urllib.request
from pathlib import Path

from evaluate_llm import ENDPOINT, parse_response, request_payload
from synthetic_corpus import VERSION, check_candidates, generate


def schedule(models, limit, seed):
    if not 1 <= len(models) <= 3 or len(set(models)) != len(models) or any(not m.strip() or len(m) > 150 for m in models):
        raise ValueError("Provide 1–3 distinct model IDs.")
    if not 1 <= limit <= 100:
        raise ValueError("Limit must be 1–100 cases.")
    rng = random.Random(seed)
    cases = generate()["cases"]
    # Interleave families so smoke runs span distinct scenario types.
    groups = {}
    for case in cases:
        groups.setdefault(case["family"], []).append(case)
    for group in groups.values():
        rng.shuffle(group)
    chosen = [group[i] for i in range(10) for group in groups.values()][:limit]
    result = []
    for case in chosen:
        order = list(models)
        rng.shuffle(order)
        result.extend((case, model) for model in order)
    return result


def run_case(model, key, case, opener=urllib.request.urlopen):
    benchmark = {"id": VERSION + ":" + case["id"], "source": case["source"]}
    digest = hashlib.sha256(json.dumps(benchmark, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    body = request_payload(model, benchmark)
    req = urllib.request.Request(ENDPOINT, data=json.dumps(body).encode(), headers={
        "Authorization": "Bearer " + key, "Content-Type": "application/json",
    }, method="POST")
    start = time.monotonic()
    try:
        with opener(req, timeout=120) as resp:
            raw = resp.read(1_000_001)
    except (urllib.error.URLError, TimeoutError):
        raise ValueError("Provider request failed.") from None
    if len(raw) > 1_000_000:
        raise ValueError("Provider response exceeds limit.")
    return parse_response(json.loads(raw), model, benchmark, digest, (time.monotonic() - start) * 1000)


def capture(models, limit, seed, max_calls, output, key, runner=run_case):
    attempts = schedule(models, limit, seed)
    if len(attempts) > max_calls:
        raise ValueError("Requested workload exceeds explicit call budget.")
    output.mkdir(parents=True, exist_ok=False)
    report = {"schema": 1, "suite": VERSION, "synthetic": True, "seed": seed,
              "requested_calls": len(attempts), "records": [], "semantic_review": "pending"}
    for i, (case, model) in enumerate(attempts, 1):
        record = {"case_id": case["id"], "family": case["family"], "model": model}
        try:
            run = runner(model, key, case)
            metrics = check_candidates(case, run["candidates"])
            filename = f"run-{i:03d}.json"
            (output / filename).write_text(json.dumps(run, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            record.update(status="captured", file=filename, version=run["version"],
                          latency_ms=run["latency_ms"], usage=run.get("usage", {}), **metrics)
        except (ValueError, KeyError, TypeError, OSError) as exc:
            record.update(status="failed", failure_type=type(exc).__name__)
        report["records"].append(record)
        temp = output / ".manifest.tmp"
        temp.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        temp.replace(output / "manifest.json")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--seed", type=int, default=20261231)
    parser.add_argument("--max-calls", type=int, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--send-fictional-benchmark", action="store_true")
    args = parser.parse_args()
    key = os.environ.get("OPENAI_API_KEY")
    if not key or not args.send_fictional_benchmark:
        parser.error("Set OPENAI_API_KEY locally and explicitly authorize billable calls.")
    try:
        result = capture(args.models, args.limit, args.seed, args.max_calls, args.output_dir, key)
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Could not start: {type(exc).__name__}\n")
    successful = sum(r["status"] == "captured" for r in result["records"])
    print(f"Captured {successful}/{result['requested_calls']} responses; human adjudication pending.")
    if successful != result["requested_calls"]:
        parser.exit(1, "Failures retained in manifest; no retries.\n")


if __name__ == "__main__":
    main()
