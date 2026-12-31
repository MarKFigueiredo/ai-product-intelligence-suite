import json
from types import SimpleNamespace

from scripts.run_model_comparison import run
from services.real_law_evaluation import SETS, evaluate, load_saved, load_set
from services.rule_engine_service import extract_obligations, interpret_package


def test_saved_results_match_the_current_engine():
    saved = load_saved()
    for name in SETS:
        assert saved["sets"][name]["after"] == evaluate(name)


def test_list_items_stay_with_their_obligation_and_get_tests():
    text = "The export must list these fields:\n\n(a)\nNIF;\n(b) total.\nThe following may be left out:\n(a) a logo.\nUsers must log in."
    rows = extract_obligations(text)
    assert [(r["obligation"], r["list_items"]) for r in rows] == [
        ("The export must list these fields:", ["NIF;", "total."]), ("Users must log in.", [])]
    assert {"Missing: NIF", "Missing: total"} <= {t["scenario"] for t in interpret_package(text)["qa_test_cases"]}


def test_bullets_without_punctuation_end_at_the_next_sentence():
    rows = extract_obligations("Invoices must include:\n- tax id\n- date\nLunch is at noon.")
    assert rows[0]["list_items"] == ["tax id", "date"]


def test_an_exemption_is_not_a_prohibition():
    assert extract_obligations("This obligation shall not apply to small firms. Esta regra não se aplica a estes casos.") == []


def test_model_comparison_counts_invented_quotes():
    first = load_set("held_out")["languages"]["en"][0]["text"].splitlines()[0]
    answer = json.dumps({"obligations": [{"obligation": first}, {"obligation": "Providers shall buy lunch."}]})
    client = SimpleNamespace(responses=SimpleNamespace(create=lambda **_: SimpleNamespace(
        output_text=answer, usage=SimpleNamespace(input_tokens=10, output_tokens=5))))
    result = run(client, "stub")
    assert result["quotes"] == 16 and result["invented_quotes"] >= 8 and result["input_tokens"] == 80
