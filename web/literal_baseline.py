"""Non-LLM comparator for synthetic product corpus: literal must-sentence extraction."""
import argparse
import json
import re
from pathlib import Path

from synthetic_corpus import VERSION, check_candidates, generate


def extract(case):
    candidates = []
    for p in case["source"]:
        for sentence in re.findall(r"[^.!?]+[.!?]?", p["text"]):
            sentence = sentence.strip()
            if re.search(r"\bmust\b", sentence, re.IGNORECASE):
                candidates.append({"claim":sentence,"paragraph":p["id"],"quote":sentence})
    return candidates


def evaluate():
    records = []
    for case in generate()["cases"]:
        candidates = extract(case)
        records.append({"case":case["id"],"family":case["family"],**check_candidates(case,candidates)})
    total = sum(r["candidate_count"] for r in records)
    return {"schema":1,"suite":VERSION,"method":"literal must sentence baseline, not LLM",
            "cases":len(records),"candidate_count":total,"exact_citations":sum(r["exact_citations"] for r in records),
            "empty_reference_false_positive_cases":sum(r["empty_reference"] and not r["abstained"] for r in records),
            "nonempty_reference_abstention_cases":sum(not r["empty_reference"] and r["abstained"] for r in records),
            "semantic_review":"pending","routing_authorized":False,
            "note":"May omit exceptions in neighboring sentences or merge multiple obligations. Literal citation precision does not establish semantic completeness."}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    a.out.write_text(json.dumps(evaluate(),indent=2)+"\n")


if __name__=="__main__":
    main()
