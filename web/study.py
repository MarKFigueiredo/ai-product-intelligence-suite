"""Counterbalanced human extraction study, no fabricated participants or LLM outputs."""
import argparse
import json
from pathlib import Path

from synthetic_corpus import VERSION, generate
from literal_baseline import extract


def design():
    cases = generate()["cases"][:20]
    return {"schema": 1, "suite": VERSION, "protocol": "human-crossover-v1",
            "cases": [{"id": c["id"], "source": c["source"], "hints": extract(c)}
                      for c in cases]}


def assignments(cohort):
    if cohort not in ("A", "B"):
        raise ValueError("Invalid cohort")
    cases = design()["cases"]
    # Each family appears once per arm, in both cohorts. Opposite arm order in B.
    return [(c["id"], "manual" if (i // 10 == 0) == (cohort == "A") else "literal_assisted")
            for i, c in enumerate(cases)]


def validate(report):
    if report.get("protocol") != "human-crossover-v1" or report.get("suite") != VERSION:
        raise ValueError("Wrong study protocol")
    cohort = report.get("cohort")
    expected = assignments(cohort)
    rows = report["records"]
    if [(r["case"], r["arm"]) for r in rows] != expected:
        raise ValueError("Incomplete or reordered study")
    for row in rows:
        t = row["seconds"]
        if type(t) not in (int, float) or not 0 <= t <= 86400:
            raise ValueError("Invalid elapsed time")
        candidates = row["candidates"]
        if not isinstance(candidates, list) or len(candidates) > 20:
            raise ValueError("Invalid candidates")
        for c in candidates:
            if set(c) != {"claim", "paragraph", "quote"} or c["paragraph"] != "P1":
                raise ValueError("Invalid candidate fields")
            if not all(isinstance(c[k], str) and c[k].strip() and len(c[k]) <= 2000
                       for k in ("claim", "quote")):
                raise ValueError("Invalid candidate content")
    return rows


def convert(reports, output):
    if len(reports) != 2 or {r.get("cohort") for r in reports} != {"A", "B"}:
        raise ValueError("One complete report per cohort required")
    entries = [(r["cohort"], row) for r in reports for row in validate(r)]
    output.mkdir()
    records = []
    timing = []
    for cohort, row in entries:
        name = f'{cohort}-{row["case"]}.json'
        (output / name).write_text(json.dumps({"candidates": row["candidates"]}), encoding="utf-8")
        records.append({"status": "captured", "file": name, "case_id": row["case"],
                        "model": row["arm"], "version": "human-crossover-v1"})
        timing.append({"cohort": cohort, "case": row["case"], "arm": row["arm"],
                       "draft_seconds": row["seconds"]})
    (output / "manifest.json").write_text(json.dumps({"suite": VERSION, "records": records}, indent=2))
    (output / "draft-timing.json").write_text(json.dumps(timing, indent=2))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--design", type=Path)
    p.add_argument("--reports", nargs=2, type=Path)
    p.add_argument("--output", type=Path)
    a = p.parse_args()
    if a.design:
        a.design.write_text("window.STUDY_DESIGN=" + json.dumps(design()) + ";\n")
    elif a.reports and a.output:
        convert([json.loads(f.read_text()) for f in a.reports], a.output)
    else:
        p.error("Supply --design or --reports A B --output DIR")


if __name__ == "__main__":
    main()
