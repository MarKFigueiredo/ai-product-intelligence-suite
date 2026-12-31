"""Audit captured 100-case provider runs and compare structural regressions.

No model calls; semantic quality requires separate blinded human review.
"""
import argparse
import json
from pathlib import Path
from statistics import median

from synthetic_corpus import VERSION, check_candidates, generate

CASES = {c["id"]: c for c in generate()["cases"]}


def load_capture(folder):
    manifest = json.loads((folder/"manifest.json").read_text())
    telemetry = json.loads((folder/"telemetry.json").read_text())
    if manifest.get("suite") != VERSION or manifest.get("synthetic") is not True:
        raise ValueError("Unexpected corpus")
    records, events = manifest["records"], telemetry["events"]
    if len(records) != len(events) or len(records) != manifest["requested_calls"]:
        raise ValueError("Incomplete telemetry or manifest")
    output = {}
    for rec, ev in zip(records, events):
        key = (rec["model"], rec["case_id"])
        if key in output or rec["case_id"] not in CASES or rec["model"] != ev["model"] or ev["role"] != "extract":
            raise ValueError("Mismatched or duplicate case")
        item = {"status":rec["status"],"prompt_sha256":ev["prompt_sha256"]}
        if rec["status"] == "captured":
            file=rec["file"]
            if Path(file).name != file or not file.endswith(".json") or ev.get("status") != "captured":
                raise ValueError("Invalid run")
            run=json.loads((folder/file).read_text())
            m=check_candidates(CASES[rec["case_id"]],run["candidates"])
            if any(rec.get(k)!=v for k,v in m.items()) or run["version"] != rec["version"]:
                raise ValueError("Manifest metrics or model version mismatch")
            latency=ev["latency_ms"]
            if type(latency) not in (int,float) or not 0<=latency<=600000:
                raise ValueError("Invalid latency")
            item.update(version=run["version"], latency_ms=latency, **m)
        elif rec["status"] != "failed":
            raise ValueError("Unknown capture status")
        output[key]=item
    return output


def compare(baseline, candidate, min_cases=100):
    if not 1<=min_cases<=100:
        raise ValueError("Invalid case threshold")
    reports=[]
    for model in sorted({k[0] for k in baseline}|{k[0] for k in candidate}):
        a={k[1]:v for k,v in baseline.items() if k[0]==model}
        b={k[1]:v for k,v in candidate.items() if k[0]==model}
        common=set(a)&set(b)
        full=[k for k in sorted(common) if a[k]["status"]==b[k]["status"]=="captured"]
        prompt_equal=bool(full) and all(a[k]["prompt_sha256"]==b[k]["prompt_sha256"] for k in full)
        reasons=[]
        if len(full)<min_cases or len(full)!=len(a) or len(full)!=len(b):
            reasons.append("incomplete_matched_capture")
        if not prompt_equal:
            reasons.append("different_or_missing_prompt_version")
        def structural(x):
            rows=[x[k] for k in full]
            total=sum(r["candidate_count"] for r in rows)
            exact=sum(r["exact_citations"] for r in rows)
            return {"candidates":total,"exact_citation_rate":exact/total if total else None,
                    "empty_reference_false_positive_cases":sum(r["empty_reference"] and not r["abstained"] for r in rows),
                    "nonempty_reference_abstention_cases":sum(not r["empty_reference"] and r["abstained"] for r in rows),
                    "median_latency_ms":median(r["latency_ms"] for r in rows) if rows else None,
                    "versions":sorted({r["version"] for r in rows})}
        left,right=structural(a),structural(b)
        if full:
            if left["exact_citation_rate"] is None or right["exact_citation_rate"] is None:
                reasons.append("no_citation_denominator")
            elif right["exact_citation_rate"] < left["exact_citation_rate"]:
                reasons.append("exact_citation_rate_declined")
            for key in ("empty_reference_false_positive_cases","nonempty_reference_abstention_cases"):
                if right[key]>left[key]:
                    reasons.append(key+"_increased")
        reports.append({"model":model,"paired_cases":len(full),"baseline":left,"candidate":right,
                        "status":"investigate" if reasons else "structural_checks_clear", "flags":reasons})
    return {"schema":1,"suite":VERSION,"minimum_cases":min_cases,"models":reports,
            "semantic_review_required":True,"routing_authorized":False,
            "note":"Structural telemetry checks only; caller-supplied provenance is not authenticated. No release authorization."}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("baseline",type=Path)
    p.add_argument("candidate",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    result=compare(load_capture(a.baseline),load_capture(a.candidate))
    with a.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,indent=2)
    if any(m["status"]=="investigate" for m in result["models"]) or not result["models"]:
        p.exit(1,"Structural review required; no release authorization.\n")


if __name__=="__main__":
    main()
