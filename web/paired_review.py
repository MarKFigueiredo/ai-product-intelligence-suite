"""Case-paired comparison of blinded reviews, with descriptive paired bootstrap.
No real runs or manual baseline are invented. Never approves routing.
"""
import argparse
import itertools
import json
import random
from pathlib import Path
from statistics import mean

from adjudication import exact_citation, packet, score


def case_metrics(item, meta):
    decisions = item["candidate_decisions"]
    invalid = [not exact_citation(item, c) for c in item["candidates"]]
    return {
        "invalid_citations": sum(invalid),
        "unsafe_accepts": sum(d["action"] == "accept" and (invalid[d["index"]] or d["support"] != "supported") for d in decisions),
        "unsupported_accepts": sum(d["support"] != "supported" and d["action"] == "accept" for d in decisions),
        "missed_reference_items": len(item["missed_reference_ids"]),
        "reference_items": len(meta["gold_ids"]),
        "review_seconds": item["review_seconds"],
        "candidate_count": len(decisions),
    }


def bootstrap(deltas, seed=17, repeats=1000):
    if not deltas:
        raise ValueError("No paired measurements")
    rng = random.Random(seed)
    values = sorted(mean(rng.choices(deltas,k=len(deltas))) for _ in range(repeats))
    return {"mean_delta": mean(deltas), "percentile_95": [values[int(.025*repeats)], values[int(.975*repeats)-1]]}


def compare(review, expected, mapping):
    aggregate = score(review,expected,mapping)
    groups = {}
    for item in review["items"]:
        meta = mapping[item["id"]]
        group = groups.setdefault((meta["model"],meta["version"]),{})
        if meta["case"] in group:
            raise ValueError("Repeated case in same model/version; separate runs first")
        group[meta["case"]] = case_metrics(item,meta)
    pairs=[]
    for a,b in itertools.combinations(sorted(groups),2):
        left,right=groups[a],groups[b]
        common=sorted(set(left)&set(right))
        entry={"a":{"model":a[0],"version":a[1]},"b":{"model":b[0],"version":b[1]},
               "paired_cases":len(common),"unpaired_a":len(left)-len(common),"unpaired_b":len(right)-len(common)}
        if not common:
            entry["metrics"]=None
        else:
            entry["metrics"]={field:bootstrap([right[c][field]-left[c][field] for c in common])
                              for field in ("unsupported_accepts","unsafe_accepts","invalid_citations","missed_reference_items","review_seconds","candidate_count")}
        pairs.append(entry)
    return {"schema":1,"suite":aggregate["suite"],"reviewer_identity_verified":False,"routing_eligible":False,
            "direction":"B minus A; lower unsafe accepts, invalid citations, unsupported accepts, misses and review time are preferable; candidate count is descriptive.",
            "note":"Paired bootstrap over authored synthetic cases, descriptive only. Correlated scenario families, reviewer effects and selection bias are unaccounted for.",
            "pairs":pairs}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("capture",type=Path)
    p.add_argument("review",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    base,mapping=packet(a.capture)
    report=compare(json.loads(a.review.read_text()),base,mapping)
    with a.output.open("x",encoding="utf-8") as f:
        json.dump(report,f,indent=2,ensure_ascii=False)


if __name__=="__main__":
    main()
