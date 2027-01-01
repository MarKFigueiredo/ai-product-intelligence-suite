"""Prepare and reconcile a three-arm study with a captured, not simulated, LLM."""
import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean, median

from adjudication import digest
from evaluate_llm import PROMPT
from study import VERSION, assignments, design, validate

PROTOCOL = "llm-human-crossover-v1"


def prepare(folder, model, version):
    manifest = json.loads((folder / "manifest.json").read_text())
    if manifest.get("suite") != VERSION:
        raise ValueError("Wrong suite")
    cases = design()["cases"]
    wanted = {c["id"]: c for c in cases}
    runs = {}
    for record in manifest["records"]:
        key = record["case_id"]
        if key not in wanted or record.get("model") != model or record.get("version") != version:
            continue
        if key in runs or record.get("status") != "captured":
            raise ValueError("Duplicate or incomplete matching capture")
        name = record["file"]
        if Path(name).name != name or not name.endswith(".json"):
            raise ValueError("Invalid run path")
        run = json.loads((folder / name).read_text())
        fixture = {"id": VERSION + ":" + key, "source": wanted[key]["source"]}
        if (run.get("mode") != "api-import" or run.get("benchmark") != fixture["id"]
                or run.get("benchmark_sha256") != digest(fixture)
                or run.get("prompt_sha256") != hashlib.sha256(PROMPT.encode()).hexdigest()
                or run.get("model") != model or run.get("version") != version):
            raise ValueError("Capture contract or provenance mismatch")
        if type(run.get("latency_ms")) not in (int, float) or not 0 <= run["latency_ms"] <= 3600000:
            raise ValueError("Invalid API latency")
        rows = run["candidates"]
        if not isinstance(rows, list) or len(rows) > 20:
            raise ValueError("Candidate count exceeds study limit")
        for row in rows:
            if set(row) != {"claim", "paragraph", "quote"} or not all(isinstance(v, str) and len(v) <= 2000 for v in row.values()) or len(row["paragraph"]) > 30 or not row["claim"].strip():
                raise ValueError("Invalid captured candidate")
        runs[key] = run
    if set(runs) != set(wanted):
        raise ValueError("Need one captured response for each of the 20 pilot cases")
    payload = {"schema": 1, "suite": VERSION, "protocol": PROTOCOL, "model": model,
               "version": version, "cases": [{"id": c["id"], "source": c["source"],
               "hints": runs[c["id"]]["candidates"]} for c in cases]}
    payload["capture_sha256"] = digest(runs)
    return payload, runs


def reconcile(folder, model, version, reports, output):
    packet, runs = prepare(folder, model, version)
    if len(reports) != 2 or {r.get("cohort") for r in reports} != {"A", "B"}:
        raise ValueError("Both cohorts required")
    entries, timing = [], []
    for r in reports:
        if r.get("protocol") != PROTOCOL or r.get("capture_sha256") != packet["capture_sha256"]:
            raise ValueError("Different capture or protocol")
        # Reuse the stricter human output validator, mapping only the arm label.
        normalized = {**r, "protocol": "human-crossover-v1", "records": [
            {**row, "arm": "literal_assisted" if row["arm"] == "llm_assisted" else row["arm"]}
            for row in r["records"]]}
        validate(normalized)
        expected = [(c, "llm_assisted" if a == "literal_assisted" else a) for c, a in assignments(r["cohort"])]
        if [(row["case"], row["arm"]) for row in r["records"]] != expected:
            raise ValueError("Unexpected arm")
        for row in r["records"]:
            name = f'{r["cohort"]}-{row["case"]}.json'
            entries.append((name, row["case"], row["arm"], row["candidates"]))
            timing.append({"cohort": r["cohort"], "case": row["case"], "arm": row["arm"], "draft_seconds": row["seconds"]})
    for key, run in runs.items():
        entries.append((f"raw-{key}.json", key, "raw_llm", run["candidates"]))
    output.mkdir()
    records = []
    for name, key, arm, candidates in entries:
        (output / name).write_text(json.dumps({"candidates": candidates}), encoding="utf-8")
        records.append({"status": "captured", "file": name, "case_id": key,
                        "model": arm, "version": PROTOCOL})
    (output / "manifest.json").write_text(json.dumps({"suite": VERSION, "records": records}, indent=2))
    paired = {a: {r["case"]: r["draft_seconds"] for r in timing if r["arm"] == a} for a in ("manual", "llm_assisted")}
    delta = [paired["llm_assisted"][c] - paired["manual"][c] for c in paired["manual"]]
    result = {"schema": 1, "protocol": PROTOCOL, "suite": VERSION, "model": model, "version": version,
              "capture_sha256": packet["capture_sha256"], "matched_cases": len(delta),
              "manual_mean_seconds": mean(paired["manual"].values()),
              "assisted_mean_seconds": mean(paired["llm_assisted"].values()),
              "mean_assisted_minus_manual_seconds": mean(delta),
              "median_assisted_minus_manual_seconds": median(delta),
              "raw_api_mean_seconds": mean(r["latency_ms"] / 1000 for r in runs.values()),
              "routing_eligible": False, "note": "Draft timing includes interruptions and excludes independent adjudication. API latency is separate, not participant productivity."}
    (output / "draft-timing.json").write_text(json.dumps({"summary": result, "records": timing}, indent=2))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("capture", type=Path)
    p.add_argument("--model", required=True)
    p.add_argument("--version", required=True)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--reports", nargs=2, type=Path)
    a = p.parse_args()
    if a.reports:
        reconcile(a.capture, a.model, a.version, [json.loads(f.read_text()) for f in a.reports], a.output)
    else:
        with a.output.open("x", encoding="utf-8") as f:
            json.dump(prepare(a.capture, a.model, a.version)[0], f, indent=2)


if __name__ == "__main__":
    main()
