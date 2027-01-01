"""Draw a 30-output sample of the blinded dossier, and compare two completed reviews of it.

python web/review_sample.py build
python web/review_sample.py agree REVIEW_A.json REVIEW_B.json
"""
import argparse
import json
import random
from pathlib import Path

from synthetic_corpus import VERSION, generate

WEB = Path(__file__).resolve().parent
FULL = WEB / "public/product/playground/blind-review-100.json"
TARGETS = [WEB / edition / "product/evaluation/paired/review/review-sample-30.json" for edition in ("public", "private")]
PER_FAMILY, SEED = 3, 20270101


def build():
    """Three outputs from each of the ten families, never the same case twice. Model names stay hidden."""
    family = {json.dumps(c["source"], sort_keys=True): (c["family"], c["id"]) for c in generate()["cases"]}
    groups = {}
    for item in json.loads(FULL.read_text(encoding="utf-8"))["items"]:
        name, case = family[json.dumps(item["source"], sort_keys=True)]
        groups.setdefault(name, []).append((case, item))
    rng, chosen = random.Random(SEED), []
    for name in sorted(groups):
        used, pool = set(), sorted(groups[name], key=lambda x: x[1]["id"])
        rng.shuffle(pool)
        for case, item in pool:
            if case not in used and len(used) < PER_FAMILY:
                used.add(case)
                chosen.append(item)
    chosen.sort(key=lambda i: i["id"])
    return {"schema": 1, "suite": VERSION, "items": chosen}


def labels(review):
    """Support label of every output, plus one yes/no label for every reference obligation."""
    out = {}
    for item in review["items"]:
        if item.get("review_seconds") is None or len(item["candidate_decisions"]) != len(item["candidates"]):
            raise ValueError("Both reviews must be complete.")
        for d in item["candidate_decisions"]:
            out[item["id"], "output", d["index"]] = d["support"]
        for g in item["reference"]:
            out[item["id"], "missed", g["id"]] = str(g["id"] in item["missed_reference_ids"])
    return out


def agree(a, b):
    """Share of equal labels and Cohen's kappa. Disagreements are listed so that the two people can discuss them."""
    if a.get("suite") != b.get("suite"):
        raise ValueError("Different review packets.")
    strip = [[{k: i[k] for k in ("id", "source", "reference", "candidates")} for i in r["items"]] for r in (a, b)]
    if sorted(strip[0], key=lambda i: i["id"]) != sorted(strip[1], key=lambda i: i["id"]):
        raise ValueError("Different review packets.")
    first, second, result = labels(a), labels(b), {"cases": len(a["items"])}
    for kind in ("output", "missed"):
        keys = [k for k in first if k[1] == kind]
        same = sum(first[k] == second[k] for k in keys) / len(keys)
        names = {first[k] for k in keys} | {second[k] for k in keys}
        chance = sum(sum(first[k] == n for k in keys) * sum(second[k] == n for k in keys) for n in names) / len(keys) ** 2
        result[kind] = {"labels": len(keys), "agreement": round(same, 3), "kappa": None if chance == 1 else round((same - chance) / (1 - chance), 3),
                        "disagreements": [{"case": k[0], "item": k[2], "first": first[k], "second": second[k]} for k in keys if first[k] != second[k]]}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("build")
    two = sub.add_parser("agree")
    two.add_argument("first", type=Path)
    two.add_argument("second", type=Path)
    args = parser.parse_args()
    if args.command == "build":
        for target in TARGETS:
            target.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    else:
        print(json.dumps(agree(*(json.loads(f.read_text(encoding="utf-8")) for f in (args.first, args.second))), indent=1))


if __name__ == "__main__":
    main()
