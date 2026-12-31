"""Reproducible, opt-in capture of repeated runs on the fixed fictional benchmark.

Import the individual JSON files into Evaluation Lab for human adjudication.
Exact citation rates are mechanical checks, not semantic precision.
"""
import argparse
import hashlib
import json
import os
import random
from datetime import datetime, timezone
from pathlib import Path

from evaluate_llm import BENCHMARK, PROTOCOL, run


def plan(models, repetitions, seed):
    if len(models) != 3 or len(set(models)) != 3 or any(not m.strip() or len(m) > 150 for m in models):
        raise ValueError("Provide three distinct, non-empty model IDs.")
    if not 1 <= repetitions <= 5:
        raise ValueError("Repetitions must be between 1 and 5.")
    rng = random.Random(seed)
    schedule = []
    for repeat in range(1, repetitions + 1):
        order = list(models)
        rng.shuffle(order)
        schedule.extend((repeat, model) for model in order)
    return schedule


def capture(models, repetitions, seed, destination, key, runner=run):
    schedule = plan(models, repetitions, seed)
    raw = BENCHMARK.read_bytes()
    benchmark_hash = hashlib.sha256(raw).hexdigest()
    benchmark = json.loads(raw)
    source = {p["id"]: p["text"] for p in benchmark["source"]}
    destination.mkdir(parents=True, exist_ok=False)
    report = {
        "schema": 1, "benchmark": benchmark["id"], "benchmark_sha256": benchmark_hash,
        "protocol": PROTOCOL, "seed": seed, "repetitions": repetitions,
        "started_utc": datetime.now(timezone.utc).isoformat(),
        "scope": "Fictional benchmark; human semantic adjudication pending.",
        "schedule": [{"repeat": r, "requested_model": m} for r, m in schedule],
        "runs": [],
    }

    def persist():
        temp = destination / ".manifest.tmp"
        temp.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        temp.replace(destination / "manifest.json")

    persist()
    for number, (repeat, model) in enumerate(schedule, 1):
        record = {"repeat": repeat, "requested_model": model, "sequence": number}
        try:
            result = runner(model, key)
            if result["benchmark_sha256"] != benchmark_hash or result["protocol"] != PROTOCOL:
                raise ValueError("Benchmark or protocol changed during capture.")
            filename = f"run-{number:02d}.json"
            (destination / filename).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
            candidates = result["candidates"]
            exact = sum(bool(c["quote"].strip()) and c["quote"] in source.get(c["paragraph"], "")
                        for c in candidates)
            record.update(status="captured", file=filename, version=result["version"],
                          latency_ms=result["latency_ms"], usage=result.get("usage", {}),
                          candidates=len(candidates), exact_citations=exact,
                          exact_citation_rate=exact / len(candidates) if candidates else None,
                          semantic_review="pending")
        except (ValueError, OSError, KeyError) as exc:
            # Do not persist provider response bodies, credentials or arbitrary exception text.
            record.update(status="failed", failure_type=type(exc).__name__)
        report["runs"].append(record)
        persist()
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", nargs=3, required=True)
    parser.add_argument("--repetitions", type=int, default=3)
    parser.add_argument("--seed", type=int, default=20261231)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--send-fictional-benchmark", action="store_true")
    args = parser.parse_args()
    if not args.send_fictional_benchmark:
        parser.error("Explicit consent to billable fictional-benchmark requests required.")
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        parser.error("Set OPENAI_API_KEY locally.")
    try:
        report = capture(args.models, args.repetitions, args.seed, args.output_dir, key)
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Capture could not start: {type(exc).__name__}\n")
    successful = sum(r["status"] == "captured" for r in report["runs"])
    print(f"Captured {successful}/{len(report['schedule'])} runs. Semantic adjudication still required.")
    if successful != len(report["schedule"]):
        parser.exit(1, "Some attempts failed; inspect manifest.json. No automatic retries.\n")


if __name__ == "__main__":
    main()
