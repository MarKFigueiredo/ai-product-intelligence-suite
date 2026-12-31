import pytest

from services.rag_service import chunk_text
from services.rule_engine_evaluation import evaluate_rule_engine
from services.rule_engine_service import (
    discovery_package,
    extract_obligations,
    interpret_package,
    scan_claims,
    timeline_package,
)

DOC = "Invoices must include the tax ID, date and total. Records should be reviewed. Payments must not use a closed account. Lunch is at noon."


def test_obligations_are_exact_sentences_with_modality():
    rows = extract_obligations(DOC, chunk_text(DOC))
    assert [r["modality"] for r in rows] == ["Mandatory", "Recommended", "Prohibited"]
    assert all(r["quote_support"] in DOC and r["source"] == "[S1]" for r in rows)


def test_first_modal_governs_the_sentence():
    text = "The system should explain why the bill cannot be generated."
    assert extract_obligations(text)[0]["modality"] == "Recommended"


def test_listed_fields_each_get_a_negative_test():
    scenarios = [t["scenario"] for t in interpret_package(DOC)["qa_test_cases"]]
    assert {"Missing: tax ID", "Missing: date", "Missing: total"} <= set(scenarios)


def test_text_without_obligations_creates_none():
    package = interpret_package("Lunch is at noon. Cats sleep.")
    assert package["obligation_extraction"] == [] and package["qa_test_cases"] == []


def test_portuguese_obligations_are_found():
    rows = extract_obligations("A fatura deve incluir o NIF. O sistema não pode exportar registos inválidos.")
    assert [r["modality"] for r in rows] == ["Mandatory", "Prohibited"]


def test_discovery_keeps_every_upstream_obligation():
    upstream = interpret_package(DOC)
    package = discovery_package({"feature_idea": "X", "persona": "Clerk"}, upstream)
    assert len(package["compliance_pipeline"]) == len(package["jira_tickets"]) == len(upstream["obligation_extraction"]) == 3
    assert "SAF-T" not in str(package)


@pytest.mark.parametrize("text,risky", [
    ("This release guarantees SAF-T compliance.", True),
    ("Ensures 100% compliance with tax rules.", True),
    ("Garante a conformidade legal.", True),
    ("This does not guarantee legal compliance.", False),
    ("Não garante a conformidade legal.", False),
])
def test_claim_scan_respects_negation(text, risky):
    assert bool(scan_claims(text)) is risky


def test_timeline_uses_only_the_supplied_notes():
    package = timeline_package("2026-03-01 10:00 | Ops | Coffee machine broke\nno date here\n2026-13-40 bad date")
    assert [e["event"] for e in package["chronological_timeline"]] == ["Coffee machine broke"]
    assert len(package["missing_information"]) == 2


def test_evaluation_reports_misses_and_exact_quotes():
    result = evaluate_rule_engine()
    assert result["overall"]["exact_quotes"] == result["overall"]["extracted"]
    assert result["overall"]["recovered"] >= 19
    assert any(d["missed"] for d in result["domains"])
    assert result["claims"]["false_alarms"] == 0
