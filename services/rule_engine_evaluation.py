"""Measure the rule engine against hand-written gold obligations."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List

from services.interpret_benchmark_service import compare_generated_to_gold
from services.rule_engine_service import extract_obligations, scan_claims

ROOT = Path(__file__).resolve().parents[1]
RESULT_FILE = ROOT / "benchmark" / "results" / "rule_engine_evaluation.json"

SCENARIOS: Dict[str, Dict[str, str]] = {
    "SAF-T invoice export (Portugal)": {"gold": "benchmark/interpret_gold_obligations.json", "text": ""},
    "Swiss QR-bill": {"gold": "sample_inputs/swiss_qr_bill_gold_obligations.json", "text": "sample_inputs/swiss_qr_bill_sample.txt"},
    "ISO 20022 structured addresses": {"gold": "sample_inputs/payments_iso20022_expected_outputs.json",
                                       "text": "sample_inputs/payments_iso20022_structured_address_sample.txt"},
}

CLAIM_CASES: List[Dict[str, Any]] = [
    {"text": "This release guarantees SAF-T compliance.", "risky": True},
    {"text": "Ensures 100% compliance with tax authority rules.", "risky": True},
    {"text": "Fully compliant and AT certified.", "risky": True},
    {"text": "No review needed.", "risky": True},
    {"text": "The export never fails.", "risky": True},
    {"text": "Garante a conformidade legal com a AT.", "risky": True},
    {"text": "You will always be on the right side of the law.", "risky": True},
    {"text": "This does not guarantee legal compliance.", "risky": False},
    {"text": "Não garante a conformidade legal.", "risky": False},
    {"text": "Adds a check for missing customer tax identifiers.", "risky": False},
    {"text": "Compliance review remains the customer's responsibility.", "risky": False},
    {"text": "The validation report lists every failed record.", "risky": False},
]


def load_scenario(name: str) -> Dict[str, Any]:
    spec = SCENARIOS[name]
    gold = json.loads((ROOT / spec["gold"]).read_text(encoding="utf-8"))
    text = (ROOT / spec["text"]).read_text(encoding="utf-8") if spec["text"] else gold["document_text"]
    rows = gold.get("gold_obligations") or gold.get("obligations") or gold.get("expected_obligations") or []
    return {"name": name, "text": text, "gold_obligations": [
        {"id": r["id"], "obligation": r.get("obligation") or r.get("summary", ""), "required_terms": r.get("required_terms", []),
         "source": r.get("source", ""), "source_quote": r.get("source_quote", "")} for r in rows]}


def _source_recovered(scenario: Dict[str, Any], generated: List[Dict[str, Any]]) -> Dict[str, int]:
    """Count gold items whose annotated source passage was extracted."""
    quotes = [" ".join(g["quote_support"].split()).lower() for g in generated]
    sections = dict(re.findall(r"^(S\d+)\.\s*(.+)$", scenario["text"], re.M))
    annotated = found = 0
    for gold in scenario["gold_obligations"]:
        if gold["source_quote"]:
            annotated += 1
            found += any(gold["source_quote"].rstrip(".").lower() in q for q in quotes)
        elif gold["source"] in sections:
            annotated += 1
            found += any(q in " ".join(sections[gold["source"]].split()).lower() for q in quotes)
    return {"annotated": annotated, "recovered": found}


def _ratio(part: int, whole: int) -> int:
    return round(100 * part / whole) if whole else 0


def evaluate_claims() -> Dict[str, Any]:
    rows = [{**c, "flagged": bool(scan_claims(c["text"]))} for c in CLAIM_CASES]
    tp = sum(r["risky"] and r["flagged"] for r in rows)
    fp = sum(not r["risky"] and r["flagged"] for r in rows)
    fn = sum(r["risky"] and not r["flagged"] for r in rows)
    return {"cases": len(rows), "caught": tp, "missed": fn, "false_alarms": fp, "rows": rows}


def evaluate_rule_engine() -> Dict[str, Any]:
    domains = []
    for name in SCENARIOS:
        scenario = load_scenario(name)
        generated = extract_obligations(scenario["text"])
        result = compare_generated_to_gold({"obligation_extraction": generated}, scenario)
        domains.append({
            "domain": name, "gold": result["gold_count"], "found": result["matched_gold_count"], "extracted": len(generated),
            "precision": result["precision_proxy"], "recall": result["recall_proxy"], "f1": result["f1_proxy"],
            "source_recovery": _source_recovered(scenario, generated),
            "exact_quotes": sum(" ".join(g["quote_support"].split()) in " ".join(scenario["text"].split()) for g in generated),
            "missed": [m["gold_obligation"] for m in result["missing_gold_obligations"]],
        })
    recovery = [d["source_recovery"] for d in domains]
    gold, found = sum(d["gold"] for d in domains), sum(d["found"] for d in domains)
    return {
        "method": "Rule-based extraction, no AI model. Match threshold 58, the same as the existing benchmark.",
        "limitations": [
            "Small synthetic texts, with gold sets written by the project author.",
            "These texts were visible while the rules were written, so this is a development set, not a held-out test.",
            "Matching is textual. It does not establish legal correctness.",
        ],
        "domains": domains,
        "overall": {"gold": gold, "found": found, "recall": _ratio(found, gold),
                    "annotated": sum(r["annotated"] for r in recovery), "recovered": sum(r["recovered"] for r in recovery),
                    "extracted": sum(d["extracted"] for d in domains), "exact_quotes": sum(d["exact_quotes"] for d in domains)},
        "claims": evaluate_claims(),
    }


def load_saved_evaluation() -> Dict[str, Any]:
    return json.loads(RESULT_FILE.read_text(encoding="utf-8")) if RESULT_FILE.exists() else evaluate_rule_engine()
