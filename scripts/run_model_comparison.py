"""Run a real model on the held-out legislation and compare it with the rule engine.

Needs OPENAI_API_KEY and makes paid API calls, one per article and language (8 in total).
python scripts/run_model_comparison.py --model MODEL --input-price X --output-price Y   (USD per million tokens)
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from services.openai_service import extract_json, get_client  # noqa: E402
from services.real_law_evaluation import load_set, score_articles  # noqa: E402

OUTPUT = ROOT / "benchmark" / "results" / "model_comparison.json"
PROMPT = """Find every duty, requirement and prohibition in the legal text below.
Leave out permissions, powers, exemptions, scope statements and definitions.
Copy each sentence exactly. When a duty introduces a list, copy the lead-in line as "obligation" and each item as a list item.
Return JSON only: {"obligations": [{"obligation": "...", "list_items": ["..."]}]}

TEXT:
"""


def run(client, model: str, max_output_tokens: int = 8000) -> dict:
    result = {"model": model, "languages": {}, "input_tokens": 0, "output_tokens": 0, "seconds": [], "invented_quotes": 0, "quotes": 0, "invalid_json": 0}
    for language, articles in load_set("held_out")["languages"].items():
        answers = {}
        for article in articles:
            start = time.perf_counter()
            response = client.responses.create(model=model, input=PROMPT + article["text"], max_output_tokens=max_output_tokens)
            result["seconds"].append(round(time.perf_counter() - start, 2))
            result["input_tokens"] += response.usage.input_tokens
            result["output_tokens"] += response.usage.output_tokens
            rows = extract_json(response.output_text).get("obligations")
            if not isinstance(rows, list):
                result["invalid_json"] += 1
                rows = []
            rows = [{"obligation": str(r.get("obligation", "")).strip(), "list_items": [str(i).strip() for i in r.get("list_items") or []]} for r in rows if isinstance(r, dict)]
            flat = " ".join(article["text"].split())
            quotes = [q for r in rows for q in [r["obligation"], *r["list_items"]] if q]
            result["quotes"] += len(quotes)
            result["invented_quotes"] += sum(" ".join(q.split()) not in flat for q in quotes)
            answers[article["text"]] = rows
        result["languages"][language] = score_articles(articles, answers.__getitem__)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--input-price", type=float)
    parser.add_argument("--output-price", type=float)
    args = parser.parse_args()
    outcome = run(get_client(), args.model)
    if args.input_price is not None and args.output_price is not None:
        outcome["cost_usd"] = round((outcome["input_tokens"] * args.input_price + outcome["output_tokens"] * args.output_price) / 1e6, 4)
    OUTPUT.write_text(json.dumps(outcome, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for lang, r in outcome["languages"].items():
        print(f"{lang}  recall {r['recall']}%  precision {r['precision']}%")
    print({k: v for k, v in outcome.items() if k != "languages"})
