"""Generate and score blinded human review of candidate outputs from a captured corpus.

Reviewer assertions are not authenticated; metrics are not a production routing gate.
"""
import argparse
import hashlib
import json
from pathlib import Path

from synthetic_corpus import VERSION, generate


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()

def packet(folder):
    manifest = json.loads((folder/"manifest.json").read_text())
    if manifest.get("suite") != VERSION:
        raise ValueError("Unsupported corpus")
    cases = {c["id"]: c for c in generate()["cases"]}
    items, mapping = [], {}
    for record in manifest["records"]:
        if record.get("status") != "captured":
            continue
        file = record["file"]
        if not isinstance(file, str) or Path(file).name != file or not file.endswith(".json"):
            raise ValueError("Invalid run filename")
        run = json.loads((folder/file).read_text())
        case = cases[record["case_id"]]
        candidates = run["candidates"]
        ident = digest({"case": case["id"], "content": candidates, "file": file})[:24]
        if ident in mapping:
            raise ValueError("Duplicate run")
        mapping[ident] = {"model": record["model"], "version": record["version"], "case": case["id"],
                          "candidate_count": len(candidates), "gold_ids": [g["id"] for g in case["gold"]]}
        items.append({"id": ident, "source": case["source"], "reference": case["gold"],
                      "candidates": candidates, "candidate_decisions": [], "missed_reference_ids": [], "review_seconds": None})
    items.sort(key=lambda i: i["id"])
    return {"schema":1,"suite":VERSION,"items":items}, mapping

def exact_citation(item, candidate):
    quote = candidate.get("quote")
    return isinstance(quote, str) and bool(quote.strip()) and any(
        p.get("id") == candidate.get("paragraph") and quote in p.get("text", "")
        for p in item["source"])


def score(review, expected, mapping):
    if review.get("suite") != VERSION:
        raise ValueError("Wrong suite")
    by_id = {i["id"]: i for i in expected["items"]}
    if len(review["items"]) != len(by_id) or {i["id"] for i in review["items"]} != set(by_id):
        raise ValueError("Incomplete or duplicate reviews")
    groups = {}
    for item in review["items"]:
        original = by_id[item["id"]]
        for field in ("source","reference","candidates"):
            if item.get(field) != original[field]:
                raise ValueError("Review source or model output changed")
        meta = mapping[item["id"]]
        decisions = item["candidate_decisions"]
        if len(decisions) != meta["candidate_count"] or {d["index"] for d in decisions} != set(range(meta["candidate_count"])):
            raise ValueError("Every candidate requires one decision")
        missed = item["missed_reference_ids"]
        if len(set(missed)) != len(missed) or not set(missed) <= set(meta["gold_ids"]):
            raise ValueError("Invalid missed reference IDs")
        t = item["review_seconds"]
        if type(t) not in (int,float) or not 0 <= t <= 86400:
            raise ValueError("Record elapsed review seconds")
        g = groups.setdefault((meta["model"],meta["version"]), {"cases":0,"candidates":0,"supported":0,"over_scope":0,
                    "unsupported":0,"unsupported_accepted":0,"invalid_citations":0,"unsafe_accepted":0,"supported_exact":0,"accepted":0,"rejected":0,"corrected":0,"reference_items":0,
                    "missed_reference_items":0,"review_seconds":0})
        g["cases"] += 1
        g["reference_items"] += len(meta["gold_ids"])
        g["missed_reference_items"] += len(missed)
        g["review_seconds"] += t
        for d in decisions:
            if d.get("support") not in {"supported","over_scope","unsupported"} or d.get("action") not in {"accept","reject","correct"}:
                raise ValueError("Invalid label")
            if not isinstance(d.get("rationale"),str) or not d["rationale"].strip():
                raise ValueError("Rationale required")
            g["candidates"]+=1
            g[d["support"]]+=1
            g[{"accept":"accepted","reject":"rejected","correct":"corrected"}[d["action"]]]+=1
            g["unsupported_accepted"]+=d["support"]!="supported" and d["action"]=="accept"
            exact = exact_citation(item, item["candidates"][d["index"]])
            g["invalid_citations"] += not exact
            g["supported_exact"] += exact and d["support"] == "supported"
            g["unsafe_accepted"] += d["action"] == "accept" and (not exact or d["support"] != "supported")
    return {"schema":1,"suite":VERSION,"reviewer_identity_verified":False,"routing_eligible":False,
            "models":[{"model":m,"version":v,**g,
                       "support_rate":g["supported"]/g["candidates"] if g["candidates"] else None,
                       "unsupported_accepted_rate":g["unsupported_accepted"]/g["candidates"] if g["candidates"] else None,
                       "unsafe_accepted_rate":g["unsafe_accepted"]/g["candidates"] if g["candidates"] else None,
                       "supported_exact_rate":g["supported_exact"]/g["candidates"] if g["candidates"] else None}
                      for (m,v),g in sorted(groups.items())]}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("capture",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--review",type=Path)
    a=p.parse_args()
    base,mapping=packet(a.capture)
    data=score(json.loads(a.review.read_text()),base,mapping) if a.review else base
    with a.output.open("x",encoding="utf-8") as f:
        json.dump(data,f,ensure_ascii=False,indent=2)

if __name__=="__main__":
    main()
