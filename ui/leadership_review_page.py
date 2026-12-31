"""Evidence for AI and product leaders: each question, the live answer and the gap."""
from __future__ import annotations

from typing import Any, Dict, List

import pandas as pd
import streamlit as st

from services.citation_verifier import grounding_summary, verify_citations_advanced
from services.lineage_service import detect_stale_artifacts, hero_lineage_state
from services.qa_coverage_service import validate_negative_test_coverage
from services.rag_service import chunk_text
from services.rule_engine_evaluation import SCENARIOS, evaluate_rule_engine, load_scenario
from services.rule_engine_service import interpret_package

UNRELATED_TEXT = "Cats like warm places. The garden has three trees. Lunch is at noon."


def live_checks() -> List[Dict[str, Any]]:
    """Run the product's own controls now and report what happened."""
    scenario = load_scenario(next(iter(SCENARIOS)))
    sources = chunk_text(scenario["text"], "scenario")
    package = interpret_package(scenario["text"], sources)
    grounded = grounding_summary(verify_citations_advanced(package, sources))
    wrong_source = chunk_text(UNRELATED_TEXT, "unrelated")
    ungrounded = grounding_summary(verify_citations_advanced(package, wrong_source))
    without_tests = validate_negative_test_coverage({**package, "qa_test_cases": []})
    with_tests = validate_negative_test_coverage(package)
    empty = interpret_package(UNRELATED_TEXT, wrong_source)
    state = hero_lineage_state()
    stale = {row["artifact_id"] for row in detect_stale_artifacts(state["artifacts"], state["links"])}
    return [
        {"check": "Correct source: claims are supported", "expected": "Average support 75% or more",
         "observed": f"{grounded['average_support_score']}%", "passed": grounded["average_support_score"] >= 75},
        {"check": "Wrong source: claims are flagged", "expected": "Average support below 42%",
         "observed": f"{ungrounded['average_support_score']}%", "passed": ungrounded["average_support_score"] < 42},
        {"check": "Unrelated text: nothing is invented", "expected": "0 obligations",
         "observed": f"{len(empty['obligation_extraction'])} obligations", "passed": not empty["obligation_extraction"]},
        {"check": "No negative tests: release is blocked", "expected": "Blocked",
         "observed": without_tests["release_gate_status"], "passed": without_tests["release_gate_status"] == "Blocked"},
        {"check": "Negative tests mapped: gate opens", "expected": "Pass",
         "observed": with_tests["release_gate_status"], "passed": with_tests["release_gate_status"] == "Pass"},
        {"check": "Changed obligation: later artefacts become stale", "expected": "Requirement, ticket and test",
         "observed": ", ".join(sorted(stale)), "passed": {"REQ-SAF-T-001", "JIRA-SAF-T-001", "QA-SAF-T-002-NEG"} <= stale},
    ]


QUESTIONS = [
    ("What problem does it solve?", "Regulatory text becomes requirements and tests by hand, and the link back to the source gets lost.",
     "User interviews. The problem statement comes from the author's ERP experience, not from a study."),
    ("How do you know the output is good?", "Gold sets in three domains, with the missed items listed above.",
     "Independent annotators and a held-out test set."),
    ("What happens when it is wrong?", "Weak claims go to human review, and the release gate blocks obligations without negative tests.",
     "Error rates measured on real documents."),
    ("Where does a person decide?", "Obligations, open wording, approvals and release claims. Roles limit who can do each step.",
     "Real identity and access control."),
    ("Which trade-offs did you make?", "Demo Mode uses rules: free, repeatable and fully quotable, but it misses paraphrases. The API mode is the opposite.",
     "A side-by-side run of a model on the same gold sets."),
    ("What does it cost to run?", "Demo Mode costs nothing. The API mode shows an estimate before each run.",
     "Measured cost and latency from real API runs."),
]


def render_leadership_review_page(settings: Dict[str, Any] | None = None) -> None:
    st.header("Evidence for AI & Product Leaders")
    st.caption("Six questions a Head of AI or Head of Product is likely to ask, answered with checks that run when this page opens.")

    checks = live_checks()
    evaluation = evaluate_rule_engine()
    overall, claims = evaluation["overall"], evaluation["claims"]
    cols = st.columns(4)
    cols[0].metric("Control checks passed", f"{sum(c['passed'] for c in checks)}/{len(checks)}")
    cols[1].metric("Source passages recovered", f"{overall['recovered']}/{overall['annotated']}")
    cols[2].metric("Strict text match", f"{overall['found']}/{overall['gold']}")
    cols[3].metric("Risky claims caught", f"{claims['caught']}/{claims['caught'] + claims['missed']}")

    st.subheader("1. The controls, tested now")
    st.table(pd.DataFrame([{"Check": c["check"], "Expected": c["expected"], "Observed": c["observed"], "Result": "Pass" if c["passed"] else "Fail"} for c in checks]).set_index("Check"))

    st.subheader("2. Quality, with the misses")
    st.dataframe(pd.DataFrame([{
        "Domain": d["domain"],
        "Source passages recovered": f"{d['source_recovery']['recovered']}/{d['source_recovery']['annotated']}" if d["source_recovery"]["annotated"] else "Not annotated",
        "Strict text match": f"{d['found']}/{d['gold']}",
        "Strict precision": f"{d['precision']}%",
        "Exact quotes": f"{d['exact_quotes']}/{d['extracted']}",
    } for d in evaluation["domains"]]), width="stretch", hide_index=True)
    st.markdown(
        "**How to read it.** *Source passages recovered* asks whether the right passage was found. *Strict text match* compares wording "
        "with the gold answer, so it penalises exact quotes when the gold answer is a paraphrase. The gap between the two shows what "
        "a language model would have to add: restating and splitting obligations."
    )
    with st.expander("What the rule engine missed"):
        for domain in evaluation["domains"]:
            if domain["missed"]:
                st.markdown(f"**{domain['domain']}**\n" + "\n".join(f"- {m}" for m in domain["missed"]))
        st.markdown("**Risky claims not caught**\n" + "\n".join(f"- {r['text']}" for r in claims["rows"] if r["risky"] and not r["flagged"]))
    st.warning("Limits of this evaluation: " + " ".join(evaluation["limitations"]))

    st.subheader("3. Six questions, and what is still missing")
    st.table(pd.DataFrame(QUESTIONS, columns=["Question", "What you can see today", "What is still missing"]).set_index("Question"))

    st.subheader("Try it yourself")
    st.markdown(
        "1. Open **Interpret** and choose *Swiss QR-bill* or *My own text*.\n"
        "2. Paste a text with *must*, *shall* or *should* and generate.\n"
        "3. In *Full Package*, download **Interpret JSON for Discover** and paste it into **Discover**: each obligation gets a requirement, a ticket and a negative test.\n"
        "4. In **Communicate**, write “guarantees compliance” and then “does not guarantee compliance”."
    )
