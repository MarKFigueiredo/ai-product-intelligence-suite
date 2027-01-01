import json
from pathlib import Path

import pytest

from services.sentence_rules_service import classify, draft_tests, split_sentences

EXAMPLES = json.loads(Path("benchmark/sentence_rules.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("example", EXAMPLES, ids=lambda e: e["sentence"][:40])
def test_app_follows_the_shared_examples(example):
    assert classify(example["sentence"]) == example["kind"]
    assert draft_tests(example["sentence"]) == example["tests"]


def test_sentences_keep_their_exact_text():
    text = "One must act. Two\nThree; four"
    assert split_sentences(text) == ["One must act.", "Two", "Three;", "four"]
    assert split_sentences("") == []
