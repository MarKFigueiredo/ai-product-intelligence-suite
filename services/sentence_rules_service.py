"""What one sentence asks for, and how to test it. Same rules as web/public/product/pipeline.js.

Both versions are checked against benchmark/sentence_rules.json, so the app and the website agree.
"""
from __future__ import annotations

import re
from typing import List

DUTY = r"must|shall|(?:is|are) required|required to|cannot|can not|may not|devem?|dever(?:á|ão)|não podem?|não poder(?:á|ão)|obrigatóri[oa]s?"
ADVICE = r"should|recommended|expected to|recomenda-se|deveriam?"
OPTION = r"may|can|optional|optionally|podem?|poder(?:á|ão)|opcional(?:mente)?"
MODAL = r"must not|shall not|may not|cannot|can not|não devem?|não dever(?:á|ão)|não podem?|must|shall|(?:is|are) required to|devem?|dever(?:á|ão)"


def _has(words: str, text: str) -> bool:
    return re.search(rf"(?<!\w)(?:{words})(?!\w)", text, re.I) is not None


def classify(sentence: str) -> str:
    """Return obligation, recommendation, permission or none. This reads wording, not legal meaning."""
    for kind, words in (("obligation", DUTY), ("recommendation", ADVICE), ("permission", OPTION)):
        if _has(words, sentence):
            return kind
    return "none"


def split_sentences(text: str) -> List[str]:
    return [s.strip() for s in re.findall(r"[^\n.!?;]+(?:[.!?;]+|$|(?=\n))", text) if s.strip()]


def draft_tests(sentence: str) -> List[str]:
    """Test ideas from the sentence itself: show it, break it, and test the exception."""
    body = re.sub(r"[.!?;]+$", "", sentence).strip()
    main, *exception = re.split(r"\s+(?:unless|except when|except if|exceto se|salvo se|a menos que)\s+", body, flags=re.I)
    found = re.match(rf"^(.*?)(?<!\w)({MODAL})(?!\w)\s*(.+)$", main, re.I)
    if not found:
        return ["Show a case that follows the sentence.", "Create a case that breaks it, and check that the problem is reported."]
    action = found.group(3).strip()
    before = re.match(r"^(.*)\s+(?:before|prior to|antes d[aeo]s?|antes de)\s+(.+)$", action, re.I)
    if re.search("not|não", found.group(2), re.I):
        tests = [f"Show that this never happens: {action}.", "Try to make it happen, and check that it is refused."]
    else:
        tests = [f"Show that this happens: {action}.",
                 f"Try to reach “{before.group(2)}” without it, and check that it is stopped." if before
                 else "Create a case where it does not happen, and check that the problem is reported."]
    return tests + [f"Test the exception on its own: {exception[0]}."] if exception else tests
