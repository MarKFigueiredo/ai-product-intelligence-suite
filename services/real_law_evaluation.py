"""Measure obligation extraction on real legislation, split into development and held-out sets."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable, Dict, List

from services.rule_engine_service import extract_obligations, split_statements

ROOT = Path(__file__).resolve().parents[1]
SET_DIR = ROOT / "benchmark" / "real_law"
RESULT_FILE = ROOT / "benchmark" / "results" / "real_law_evaluation.json"
SETS = ("development", "held_out")
Extractor = Callable[[str], List[Dict[str, Any]]]


def load_set(name: str) -> Dict[str, Any]:
    return json.loads((SET_DIR / f"{name}.json").read_text(encoding="utf-8"))


def _percent(part: int, whole: int) -> int:
    return round(100 * part / whole) if whole else 0


def score_articles(articles: List[Dict[str, Any]], extract: Extractor = extract_obligations) -> Dict[str, Any]:
    """Compare each sentence or list item with its label. A list item counts when it is kept under its obligation."""
    count = {"D": [0, 0], "L": [0, 0], "N": [0, 0]}
    missed, false_alarms = [], []
    for article in articles:
        found = set()
        for row in extract(article["text"]):
            found.add(row["obligation"])
            found.update(row.get("list_items", []))
        for unit, label in zip(split_statements(article["text"]), article["labels"], strict=True):
            count[label][1] += 1
            if unit in found:
                count[label][0] += 1
                if label == "N":
                    false_alarms.append(f"Article {article['article']}: {unit}")
            elif label != "N":
                missed.append(f"Article {article['article']}: {unit}")
    hits, wanted, wrong = count["D"][0] + count["L"][0], count["D"][1] + count["L"][1], count["N"][0]
    recall, precision = hits / wanted, hits / (hits + wrong) if hits + wrong else 0.0
    return {
        "units": wanted + count["N"][1], "wanted": wanted, "found": hits, "recall": _percent(hits, wanted),
        "precision": round(100 * precision), "f1": round(200 * precision * recall / (precision + recall)) if precision + recall else 0,
        "sentences": {"found": count["D"][0], "total": count["D"][1]}, "list_items": {"found": count["L"][0], "total": count["L"][1]},
        "false_alarms": {"count": wrong, "total": count["N"][1]}, "missed": missed, "wrongly_extracted": false_alarms,
    }


def evaluate(name: str, extract: Extractor = extract_obligations) -> Dict[str, Any]:
    return {language: score_articles(articles, extract) for language, articles in load_set(name)["languages"].items()}


def load_saved() -> Dict[str, Any]:
    return json.loads(RESULT_FILE.read_text(encoding="utf-8"))
