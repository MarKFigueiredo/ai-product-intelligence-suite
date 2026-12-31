"""Deterministic, extractive processing of the reviewer's own input.

Demo Mode used to return one fixed answer whatever the reviewer typed. This
module processes the actual text with explicit rules, so a reviewer can test the
workflow with their own material at no API cost. It is extractive: every
obligation is an exact sentence of the source. It is not an LLM and it does not
interpret law. Its measured accuracy is in services/rule_engine_evaluation.py.
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Dict, List, Sequence

PROHIBITED = re.compile(
    r"\b(must not|shall not|may not|cannot|can not|must no longer|"
    r"n[aã]o pode(?:m)?|n[aã]o deve(?:m)?|proibid[oa]s?)\b", re.I)
MANDATORY = re.compile(
    r"\b(must|shall|is required to|are required to|required to|has to|have to|can only be|is mandatory|"
    r"deve(?:m)?|obrigat[oó]ri[oa]s?|tem de|t[eê]m de|h[aá] que|(?:é|são) sujeit[oa]s?|"
    # Portuguese law often states a duty in the plain present tense, without a modal verb.
    r"asseguram?|garantem|elaboram?|conservam?|informam?|disponibilizam?|ponderam?|cooperam?|notificam?)\b", re.I)
RECOMMENDED = re.compile(r"\b(should|is recommended|are recommended|recommended|recomend[ae]-se|dever[aá](?:o)?)\b", re.I)
# "Shall not apply" lifts a duty; it does not forbid anything.
EXEMPTION = re.compile(r"\b(?:shall|do|does|must) not (?:apply|affect)\b|\bnão (?:se aplica(?:m)?|afeta(?:m)?|é aplicável|são aplicáveis)\b", re.I)
CONDITIONAL = re.compile(
    r"\b(where applicable|when applicable|if applicable|unless|except|exception|if|when|where|"
    r"quando aplic[aá]vel|se aplic[aá]vel|salvo|exceto)\b", re.I)
AMBIGUOUS = re.compile(
    r"\b(where applicable|if applicable|sufficient|appropriate|reasonable|adequate|timely|relevant|"
    r"unless|exception|quando aplic[aá]vel|adequad[oa]|suficiente)\b", re.I)
LABEL = re.compile(r"^\s*(?:S\d+[.)]|\d+[.)]|[-*•]|\([a-z]{1,4}\)|[a-z]\))(?:\s+|$)")
BULLET = re.compile(r"^\s*(?:[-*•]|\([a-z]{1,4}\)|[a-z]\))(?:\s+|$)")
LIST_CONTINUES = re.compile(r"(?:[:;,]|[;,]\s*(?:and|or|e|ou))\s*$", re.I)

CLAIM_RULES = [
    (re.compile(r"(?:guarante\w*|ensur\w*|assur\w*|garant\w*|assegur\w*)[^.!?\n]{0,45}(?:complian\w*|conformidade|legal)", re.I),
     "High", 90, "Promises a legal outcome that a product check cannot deliver.",
     "Helps identify selected data issues before export; compliance review remains the customer's responsibility."),
    (re.compile(r"\b(?:fully|100\s?%|totally|totalmente)\s*(?:compliant|compliance|conforme)\b", re.I),
     "High", 90, "States complete compliance without a defined scope.",
     "Supports the validation rules listed in the release scope."),
    (re.compile(r"\bcertified by\b|\b(?:AT|SEFAZ|tax authority)[- ]?certified\b|\bcertificad[oa] pela\b", re.I),
     "High", 88, "Certification claims need the certificate reference and version.",
     "State the certificate number, issuing authority and software version, or remove the claim."),
    (re.compile(r"\bno (?:manual |human |further )?review (?:is |will be )?(?:needed|required|necessary)\b|\bsem revis[aã]o\b", re.I),
     "High", 85, "Removes the human accountability that regulated work requires.",
     "Use the validation report alongside your normal compliance review."),
    (re.compile(r"\b(?:never fails|always works|error[- ]free|zero errors|no risk|nunca falha|sem erros)\b", re.I),
     "High", 80, "Absolute reliability claim that no test evidence can support.",
     "Describe what was tested and the known limitations."),
    (re.compile(r"\b(?:prevents?|eliminates?|blocks?) all\b|\b(?:every|all) (?:accounting |customer )?(?:setups?|configurations?|cases)\b", re.I),
     "Medium", 63, "Implies complete coverage of cases that may vary by configuration.",
     "Name the configurations and validation checks that are covered."),
]
NEGATED = re.compile(
    r"\b(?:not|never|no|cannot|can't|doesn't|does not|do not|don't|n[aã]o|nunca)\b[^.!?;,\n]{0,28}$", re.I)

SEVERITY_WORDS = [
    (9, re.compile(r"\b(escalat\w*|outage|breach|data loss|legal|deadline|critical|injur\w*)\b", re.I)),
    (7, re.compile(r"\b(fail\w*|missing|blocked|error|bug|incorrect|rejected|broke\w*|paus\w*)\b", re.I)),
    (5, re.compile(r"\b(delay\w*|risk|gap|review|investigat\w*|open)\b", re.I)),
]


def _units(text: str) -> List[tuple[str, bool]]:
    """Return each sentence or list item, and whether it carried a list marker."""
    parts = re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9\"“])|\n+", text or "")
    units, marker = [], False
    for part in parts:
        body, marker = LABEL.sub("", part).strip(), marker or bool(BULLET.match(part))
        if body:  # a marker alone on its line belongs to the next line
            units.append((body, marker))
            marker = False
    return units


def split_statements(text: str) -> List[str]:
    """Split into sentences, keeping each one exactly as written in the source."""
    return [unit for unit, _ in _units(text) if len(unit) > 8]


def modality(sentence: str) -> str | None:
    """Classify by the first modal verb, because it governs the main clause."""
    if EXEMPTION.search(sentence):
        return None
    hits = [(m.start(), rank, kind) for rank, (kind, pattern) in enumerate(
        (("Prohibited", PROHIBITED), ("Mandatory", MANDATORY), ("Recommended", RECOMMENDED))) if (m := pattern.search(sentence))]
    return min(hits)[2] if hits else None


def _source_id(quote: str, sources: Sequence[Any]) -> str:
    flat = " ".join(quote.split())
    for source in sources:
        if flat in " ".join(source.text.split()):
            return f"[{source.id}]"
    return ""


def _field_list(sentence: str) -> List[str]:
    """Return the items of an explicit list such as 'must include A, B and C'."""
    match = re.search(r"\b(?:include|contain|incluir|conter)\s+(.+?)[.]?$", sentence, re.I)
    if not match or "," not in match.group(1):
        return []
    items = re.split(r",\s*(?:and\s+|e\s+)?|\s+and\s+|\s+e\s+", match.group(1))
    cleaned = [re.sub(r"^(?:the|a|an|o|os|as)\s+", "", i.strip(), flags=re.I) for i in items]
    return [i for i in cleaned if 2 < len(i) <= 80][:10]


def _tests_for(index: int, row: Dict[str, Any]) -> List[Dict[str, Any]]:
    fields = [_short(i.rstrip(" ;,."), 120) for i in row.get("list_items", [])] or _field_list(row["obligation"])
    scenarios = [f"Missing: {f}" for f in fields] or [f"Input breaks this rule: {_short(row['obligation'])}"]
    return [{"test_id": f"TC{index}-N{n}", "obligation_id": row["obligation_id"], "type": "Negative", "scenario": s,
             "expected_result": _expected(row["modality"]), "source": row["source"], "status": "Draft, not executed"}
            for n, s in enumerate(scenarios, 1)]


def extract_obligations(text: str, sources: Sequence[Any] = ()) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    seen: set[str] = set()
    previous, parent = "", None
    in_list = False
    for sentence, bullet in _units(text):
        continues = bool(previous) and (bool(LIST_CONTINUES.search(previous)) or (in_list and bullet))
        in_list = continues or sentence.rstrip().endswith(":")
        if continues and parent is not None:
            parent["list_items"].append(sentence)
            parent["mandatory_fields"] = "; ".join(_short(i.rstrip(" ;,."), 120) for i in parent["list_items"])
            previous = sentence
            continue
        kind = None if continues or len(sentence) <= 8 else modality(sentence)
        previous, parent = sentence, None
        key = sentence.lower()
        if not kind or key in seen:
            continue
        seen.add(key)
        ambiguous = AMBIGUOUS.search(sentence)
        condition = CONDITIONAL.search(sentence)
        rows.append({
            "obligation_id": f"O{len(rows) + 1}",
            "obligation": sentence,
            "modality": kind,
            "mandatory_fields": "; ".join(_field_list(sentence)) or "Not listed explicitly in the source",
            "exceptions": f"Conditional wording: '{condition.group(0)}'" if condition else "None stated in this sentence",
            "source": _source_id(sentence, sources) if sources else "",
            "quote_support": sentence,
            "extraction_method": "Rule-based, exact sentence",
            "human_review": f"Interpret '{ambiguous.group(0)}'" if ambiguous else "Confirm scope",
            "list_items": [],
        })
        parent = rows[-1] if sentence.rstrip().endswith(":") else None
    return rows


def _short(text: str, limit: int = 96) -> str:
    return text if len(text) <= limit else text[: limit - 1].rsplit(" ", 1)[0] + "…"


def _expected(kind: str) -> str:
    return {
        "Mandatory": "Blocked, with the failed rule and reason shown",
        "Prohibited": "Rejected, with the prohibited condition shown",
        "Recommended": "Warning shown and recorded for review",
    }[kind]


def interpret_package(text: str, sources: Sequence[Any] = ()) -> Dict[str, Any]:
    """Build an Interpret-shaped package from the reviewer's own document."""
    obligations = extract_obligations(text, sources)
    counts = {k: sum(o["modality"] == k for o in obligations) for k in ("Mandatory", "Prohibited", "Recommended")}
    review = [
        {"item": f"{o['obligation_id']}: {_short(o['obligation'])}", "reason": o["human_review"], "reviewer": "Compliance"}
        for o in obligations if o["human_review"] != "Confirm scope" or o["modality"] == "Recommended"
    ]
    if not obligations:
        review = [{"item": "Whole document", "reason": "No obligation wording found (must, shall, should, deve…)", "reviewer": "Compliance"}]
    return {
        "executive_summary": (
            f"{len(obligations)} obligation sentences found: {counts['Mandatory']} mandatory, {counts['Prohibited']} prohibitions "
            f"and {counts['Recommended']} recommendations. Extracted by rules from your text; no AI model was called."
            if obligations else
            "No obligation wording was found in this text, so no requirements were created."
        ),
        "obligation_extraction": obligations,
        "traceability_matrix": [
            {"obligation_id": o["obligation_id"], "source": o["source"], "obligation": o["obligation"],
             "requirement": f"R{i}", "test_case": f"TC{i}-N1", "quote_support": o["quote_support"]}
            for i, o in enumerate(obligations, 1)
        ],
        "product_requirements": [
            {"requirement_id": f"R{i}", "obligation_id": o["obligation_id"], "requirement": o["obligation"],
             "source": o["source"], "quote_support": o["quote_support"],
             "implementation_readiness": "Needs compliance review" if o["human_review"] != "Confirm scope" else "Ready for scoping"}
            for i, o in enumerate(obligations, 1)
        ],
        "validation_rules": [
            {"rule_id": f"VR{i}", "obligation_id": o["obligation_id"], "logic": o["obligation"],
             "severity": "Warning" if o["modality"] == "Recommended" else "Blocking",
             "source": o["source"], "quote_support": o["quote_support"]}
            for i, o in enumerate(obligations, 1)
        ],
        "qa_test_cases": [test for i, o in enumerate(obligations, 1) for test in _tests_for(i, o)],
        "source_quote_candidates": [
            {"claim": o["obligation"], "citation": o["source"], "quote_support": o["quote_support"]} for o in obligations
        ],
        "human_review_queue": review,
        "risks": [
            {"risk": f"{o['obligation_id']} uses open wording ({o['human_review']})", "severity": "Medium",
             "mitigation": "Agree the interpretation with Compliance before development"}
            for o in obligations if o["human_review"] != "Confirm scope"
        ],
        "decision_log": [
            {"decision": "Treat recommendations as warnings, not blockers", "owner": "Product + Compliance",
             "reason": "The source uses 'should' or 'recommended'", "status": "Needs sign-off"}
        ] if counts["Recommended"] else [],
        "open_questions": [f"{o['obligation_id']}: {o['human_review']}" for o in obligations if o["human_review"] != "Confirm scope"],
        "_generation": {"mode": "rule_based", "model_called": False},
    }


def _upstream_obligations(interpret: Dict[str, Any] | None, context: str) -> List[Dict[str, Any]]:
    rows = []
    for i, row in enumerate((interpret or {}).get("obligation_extraction", []) or [], 1):
        if isinstance(row, dict) and row.get("obligation"):
            rows.append({"obligation_id": row.get("obligation_id") or f"O{i}", "obligation": row["obligation"],
                         "modality": row.get("modality") or modality(str(row.get("quote_support") or row["obligation"])) or "Mandatory",
                         "human_review": row.get("human_review") or "Confirm scope"})
    return rows or extract_obligations(context)


def discovery_package(inputs: Dict[str, Any], interpret: Dict[str, Any] | None) -> Dict[str, Any]:
    """Turn upstream obligations into a traceable discovery package."""
    idea = str(inputs.get("feature_idea", "")).strip()
    persona = str(inputs.get("persona", "")).strip() or "User"
    rows = _upstream_obligations(interpret, str(inputs.get("compliance_context", "")))
    origin = "Interpret JSON" if (interpret or {}).get("obligation_extraction") else "Compliance context field"
    return {
        "executive_summary": f"{idea} — {len(rows)} obligations carried into delivery from: {origin}." if rows
        else f"{idea} — no obligations supplied, so requirements and tests cannot be traced yet.",
        "problem_statement": f"To validate with {persona}: is this problem frequent and costly enough? Idea under test: {idea}",
        "personas": [{"persona": persona, "context": inputs.get("business_context", ""), "status": "Hypothesis"}],
        "jobs_to_be_done": [{"job": idea, "success_outcome": "To be agreed with users"}],
        "interpret_inputs_used": [{"obligation_id": r["obligation_id"], "source": origin, "how_used": "One requirement, one story, one negative test"} for r in rows],
        "assumptions_to_test": [{"assumption": f"{persona} would change current behaviour for this feature",
                                 "validation_method": "5 interviews plus a review of support tickets",
                                 "risk_if_wrong": "Building a feature nobody adopts"}],
        "trade_off_analysis": [{"decision": "Block or warn", "option_a": "Block every breach", "option_b": "Warn on recommendations",
                                "recommendation": "Block mandatory rules and prohibitions; warn on recommendations"}] if rows else [],
        "mvp_scope": [_short(r["obligation"], 140) for r in rows if r["modality"] != "Recommended"] or ["Define the obligations in scope first"],
        "dependencies": [{"dependency": "Compliance interpretation", "owner": "Compliance", "risk": f"{r['obligation_id']}: {r['human_review']}"}
                         for r in rows if r["human_review"] != "Confirm scope"],
        "success_metrics": [{"metric": "Seeded rule breaches detected", "target": "Set after the baseline run",
                             "measurement_method": "Run the negative tests below on a seeded dataset"}],
        "compliance_pipeline": [{"obligation": f"{r['obligation_id']} — {r['obligation']}", "requirement": f"R{i} — {_short(r['obligation'])}",
                                 "jira": f"STORY {i} — {_short(r['obligation'], 70)}", "qa": f"TC{i}-N1 — {_expected(r['modality'])}",
                                 "status": "Needs compliance review" if r["human_review"] != "Confirm scope" else "Ready for scoping"}
                                for i, r in enumerate(rows, 1)],
        "qa_test_matrix": [{"obligation_id": r["obligation_id"], "test_case": f"Input breaks: {_short(r['obligation'])}", "type": "Negative",
                            "expected_result": _expected(r["modality"]), "priority": "Medium" if r["modality"] == "Recommended" else "High"} for r in rows],
        "jira_tickets": [{"issue_type": "Story", "summary": _short(r["obligation"], 90), "description": f"Implements {r['obligation_id']}: {r['obligation']}",
                          "acceptance_criteria": _expected(r["modality"]), "priority": "Medium" if r["modality"] == "Recommended" else "High"} for r in rows],
        "decision_log": [{"decision": "Scope comes only from supplied obligations", "reason": "Keeps every story traceable", "status": "Proposed", "owner": "Product"}],
        "what_would_invalidate_this_feature": [{"signal": f"{persona} does not recognise the problem", "threshold": "Fewer than 3 of 5 interviews",
                                                "product_response": "Stop and revisit discovery"}],
        "approval_workflow": [{"team": t, "approval": a, "status": "Required"} for t, a in
                              (("Product", "Scope and traceability"), ("QA", "Negative test matrix"), ("Legal/Compliance", "Interpretation of open wording"))],
        "_generation": {"mode": "rule_based", "model_called": False},
    }


def scan_claims(text: str) -> List[Dict[str, Any]]:
    """Find risky release claims, ignoring claims the sentence itself negates."""
    found: List[Dict[str, Any]] = []
    for sentence in split_statements(text) or ([text.strip()] if text and text.strip() else []):
        for pattern, risk, score, reason, rewrite in CLAIM_RULES:
            match = pattern.search(sentence)
            if match and not NEGATED.search(sentence[: match.start()]):
                found.append({"sentence_or_claim": sentence, "matched_text": match.group(0), "risk": risk, "risk_score": score,
                              "reason": reason, "safer_rewrite": rewrite})
                break
    return found


def release_package(inputs: Dict[str, Any]) -> Dict[str, Any]:
    notes = str(inputs.get("technical_notes", "")).strip()
    claims = scan_claims(notes)
    risky = {c["sentence_or_claim"] for c in claims}
    safe = [s for s in split_statements(notes) if s not in risky]
    return {
        "executive_summary": f"{len(claims)} risky claims found in {len(split_statements(notes))} sentences. Checked by rules; no AI model was called.",
        "customer_facing_release_note": " ".join(safe + [c["safer_rewrite"] for c in claims]),
        "internal_support_note": "Do not go beyond the customer note. Send questions about legal effect to Compliance.",
        "engineering_summary": notes,
        "sentence_risk_review": claims,
        "claim_safety_review": [{"risky_claim": c["sentence_or_claim"], "classification": f"{c['risk']} risk", "why_risky": c["reason"],
                                 "safer_rewrite": c["safer_rewrite"], "risk_score": c["risk_score"]} for c in claims],
        "before_after_copy_examples": [{"before_claim": c["sentence_or_claim"], "risk": c["reason"], "after_safer_copy": c["safer_rewrite"]} for c in claims],
        "qa_checklist": [{"check": _short(s, 120), "owner": "QA", "status": "Not started"} for s in safe],
        "approval_workflow": [{"team": t, "approval_scope": s, "required_before_release": True, "status": "Required"} for t, s in
                              (("Product", "Scope"), ("QA", "Test evidence"), ("Legal/Compliance", "Customer wording"))],
        "_generation": {"mode": "rule_based", "model_called": False},
    }


TS = re.compile(r"(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?")


def _parse_event(line: str) -> Dict[str, Any] | None:
    match = TS.search(line)
    if not match:
        return None
    try:
        datetime.strptime(match.group(1), "%Y-%m-%d")
    except ValueError:
        return None
    actor, text = "Not stated", (line[: match.start()] + line[match.end():]).strip(" []|:-")
    if "|" in text:
        head, _, tail = text.partition("|")
        actor, text = head.strip(), tail.strip()
    elif re.match(r"^[\w .&/-]{2,32}:\s", text):
        actor, _, text = text.partition(":")
    score = next((s for s, p in SEVERITY_WORDS if p.search(text)), 3)
    stamp = f"{match.group(1)} {match.group(2)}" if match.group(2) else match.group(1)
    return {"date": match.group(1), "timestamp": stamp, "event": text.strip(), "event_type": "Logged event", "actor": actor.strip(),
            "owner": actor.strip(), "source_or_note": "Your notes", "severity": "High" if score >= 7 else "Medium" if score >= 5 else "Low",
            "severity_score": score}


def timeline_package(notes: str) -> Dict[str, Any]:
    events, undated = [], []
    for line in (notes or "").splitlines():
        if not line.strip():
            continue
        event = _parse_event(line)
        (events if event else undated).append(event or line.strip())
    unique = {(e["timestamp"], e["actor"], e["event"]): e for e in events}
    events = sorted(unique.values(), key=lambda e: e["timestamp"])
    top = max(events, key=lambda e: e["severity_score"], default=None)
    actors: Dict[str, int] = {}
    for event in events:
        actors[event["actor"]] = actors.get(event["actor"], 0) + 1
    return {
        "executive_one_page_brief": {
            "what_happened": top["event"] if top else "No dated events found. Start each line with a date, for example 2026-03-02 09:00.",
            "why_it_matters": f"Highest severity {top['severity_score']}/10, set by keywords. A person must confirm it." if top else "Cannot be assessed yet.",
            "decision_needed": "Confirm severity and owner for the highest-scored event." if top else "Add dated notes.",
            "recommended_next_action": f"Ask {top['actor']} for evidence of the event on {top['timestamp']}." if top else "Add dated notes.",
        },
        "chronological_timeline": events,
        "actor_map": [{"actor": a, "role": "From your notes", "involvement": f"{n} logged event(s)"} for a, n in actors.items()],
        "contradictions_or_inconsistencies": [],
        "missing_information": [f"Undated line: {_short(u, 120)}" for u in undated],
        "_generation": {"mode": "rule_based", "model_called": False},
    }
