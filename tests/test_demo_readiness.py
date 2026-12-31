from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

from config import WORKFLOWS
from services import usage_metrics_service as usage
from services.approval_workflow_service import can_transition
from services.lineage_service import detect_stale_artifacts, hero_lineage_state
from services.portfolio_demo_service import release_gate_dashboard
from services.run_comparison_service import compare_runs, latest_run_comparison

APP = str(Path(__file__).resolve().parents[1] / "app.py")


@pytest.fixture(autouse=True)
def isolated_usage_db(tmp_path, monkeypatch):
    """Keep test runs out of the local usage store."""
    db = tmp_path / "usage.db"
    for name in dir(usage):
        function = getattr(usage, name)
        defaults = getattr(function, "__kwdefaults__", None)
        if defaults and "db_path" in defaults:
            monkeypatch.setitem(defaults, "db_path", db)
        elif callable(function) and getattr(function, "__defaults__", None) and usage.USAGE_DB_FILE in function.__defaults__:
            monkeypatch.setattr(function, "__defaults__", tuple(db if d == usage.USAGE_DB_FILE else d for d in function.__defaults__))
    return db


def open_page(label: str, role: str = "Product Manager") -> AppTest:
    app = AppTest.from_file(APP, default_timeout=60).run()
    next(r for r in app.radio if r.label == "Review mode").set_value("Full artifact map").run()
    if role != "Product Manager":
        next(s for s in app.selectbox if s.label == "Role simulation").set_value(role).run()
    return next(r for r in app.radio if r.label == "Workflow").set_value(label).run()


def field(app, kind, label):
    return next(e for e in getattr(app, kind) if e.label.startswith(label))


def generate(app):
    return next(b for b in app.button if b.label.startswith("Generate")).click().run()


def page_text(app) -> str:
    return " ".join(str(e.value) for kind in ("markdown", "info", "warning", "error", "success", "caption") for e in getattr(app, kind))


@pytest.mark.parametrize("label", list(WORKFLOWS))
def test_every_page_opens(label):
    assert not open_page(label).exception


def test_interpret_processes_the_reviewers_text():
    app = open_page("Interpret — Compliance-to-Product Studio")
    field(app, "selectbox", "Example document").set_value("My own text").run()
    field(app, "text_area", "Or paste current").set_value("Drivers must wear a helmet. Visitors should sign in.").run()
    field(app, "text_input", "Target product").set_value("Site access").run()
    app = generate(app)
    text = page_text(app)
    assert not app.exception and not app.error
    assert "Drivers must wear a helmet." in text and "CustomerTaxID" not in text


def test_discover_does_not_answer_with_the_sample():
    app = open_page("Discover — Product Discovery Studio")
    field(app, "text_area", "Feature idea").set_value("Pizza loyalty app")
    field(app, "text_area", "Compliance context").set_value("Points must expire after 12 months.")
    text = page_text(generate(app))
    assert "Points must expire after 12 months." in text and "Validate critical SAF-T" not in text


def test_empty_input_is_refused():
    app = open_page("Communicate — Release Readiness Copilot")
    field(app, "text_area", "Technical change").set_value("")
    assert "Fill in before generating" in page_text(generate(app))


def test_auditor_cannot_generate():
    app = generate(open_page("Discover — Product Discovery Studio", role="Auditor"))
    assert "can review but not generate" in page_text(app)


def test_approval_changes_are_kept():
    app = open_page("Approval Workflow", role="Compliance Reviewer")
    app = next(b for b in app.button if b.label == "Apply transition locally").click().run()
    assert next(m for m in app.metric if m.label == "Approved/exported").value == "1"


def test_qa_role_can_complete_qa_review():
    assert can_transition("PM reviewed", "QA reviewed", "QA")["allowed"]


def test_staleness_reaches_indirect_artifacts():
    state = hero_lineage_state()
    stale = {r["artifact_id"] for r in detect_stale_artifacts(state["artifacts"], state["links"])}
    assert stale == {"REQ-SAF-T-001", "JIRA-SAF-T-001", "QA-SAF-T-002-NEG"}


def test_review_gate_warns_while_an_obligation_is_open():
    gate = next(g for g in release_gate_dashboard()["gates"] if g["gate"] == "Obligation review completed")
    assert gate["status"] == "Warning" and "O-SAF-T-002" in gate["reason"]


def test_comparison_direction_depends_on_the_metric():
    rows = {r["metric"]: r["direction"] for r in compare_runs(
        {"metrics": {"unsupported_claim_rate": 50, "human_review_rate": 100, "average_citation_support": 5, "only_a": 1}, "input_bytes": 10},
        {"metrics": {"unsupported_claim_rate": 10, "human_review_rate": 22, "average_citation_support": 89}, "input_bytes": 11})}
    assert rows == {"unsupported_claim_rate": "improved", "human_review_rate": "changed", "average_citation_support": "improved",
                    "only_a": "not comparable", "input_bytes": "changed"}


def test_comparison_only_uses_runs_of_one_workflow(monkeypatch):
    runs = [{"workflow": w, "run_id": i, "metrics": {}} for i, w in enumerate(["Discover", "Interpret", "Interpret"])]
    monkeypatch.setattr("services.run_comparison_service.list_workflow_runs", lambda limit: runs)
    result = latest_run_comparison()
    assert result["workflow"] == "Interpret" and (result["run_a"]["run_id"], result["run_b"]["run_id"]) == (2, 1)


def test_multi_passage_document_cites_the_right_passage():
    app = open_page("Interpret — Compliance-to-Product Studio")
    app = field(app, "selectbox", "Example document").set_value("Swiss QR-bill").run()
    assert not app.exception
    support = next(m.value for m in app.markdown if "Avg support" in str(m.value))
    assert int(support.split('metric-value">')[1].split("%")[0]) >= 75
