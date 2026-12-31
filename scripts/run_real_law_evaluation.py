"""Score the rule engine on real legislation and save the results shown in the app.

python scripts/run_real_law_evaluation.py [--before COMMIT] [--corpus data/]
--corpus points at a copy of the AI Act corpus and adds the full-volume run.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from services.real_law_evaluation import RESULT_FILE, SETS, evaluate  # noqa: E402
from services.rule_engine_service import extract_obligations  # noqa: E402


def extractor_at(commit: str):
    """Load the rule engine as it was at an earlier commit."""
    source = subprocess.check_output(["git", "-C", str(ROOT), "show", f"{commit}:services/rule_engine_service.py"], text=True)
    path = Path(tempfile.mkdtemp()) / "engine_before.py"
    path.write_text(source, encoding="utf-8")
    spec = importlib.util.spec_from_file_location("engine_before", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.extract_obligations


def full_volume(corpus: Path) -> dict:
    """Run every article in both languages and check that each quote exists in its source."""
    articles = rows = quotes = exact = characters = 0
    start = time.perf_counter()
    for language in ("en", "pt"):
        for article in json.loads((corpus / language / "articles.json").read_text(encoding="utf-8"))["articles"]:
            articles += 1
            characters += len(article["body"])
            flat = " ".join(article["body"].split())
            for row in extract_obligations(article["body"]):
                rows += 1
                for quote in [row["quote_support"], *row["list_items"]]:
                    quotes += 1
                    exact += " ".join(quote.split()) in flat
    return {"articles": articles, "characters": characters, "obligations": rows, "quotes": quotes, "exact_quotes": exact,
            "seconds": round(time.perf_counter() - start, 2)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", default="c8d367d")
    parser.add_argument("--corpus", type=Path)
    args = parser.parse_args()
    before = extractor_at(args.before)
    saved = json.loads(RESULT_FILE.read_text(encoding="utf-8")) if RESULT_FILE.exists() else {}
    result = {
        "before_commit": args.before,
        "sets": {name: {"before": evaluate(name, before), "after": evaluate(name)} for name in SETS},
        "full_volume": full_volume(args.corpus) if args.corpus else saved.get("full_volume"),
    }
    RESULT_FILE.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for name, pair in result["sets"].items():
        for stage, languages in pair.items():
            for language, r in languages.items():
                print(f"{name:12} {stage:6} {language}  recall {r['recall']}%  precision {r['precision']}%")
    print(result["full_volume"])
