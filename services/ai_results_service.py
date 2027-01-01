"""Results of the real AI models, read from the same files that the website publishes."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict

ROOT = Path(__file__).resolve().parents[1]


def _read(path: str) -> Any:
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def load_ai_results() -> Dict[str, Any]:
    search = _read("benchmark/results/law_retrieval.json")["summary"]
    benchmark = _read("web/public/product/playground/full-benchmark.json")
    repeated = _read("web/server/repeat-product.json")
    return {
        "search": {"keywords": search["plain"]["bm25"]["top5"], "semantic": search["plain"]["openai"]["top5"], "total": search["plain"]["bm25"]["n"],
                   "legal_keywords": search["legal"]["bm25"]["top5"], "legal_total": search["legal"]["bm25"]["n"]},
        "repeated": {"passed": repeated["all_checks_passed"], "runs": repeated["runs"], "usd_per_run": repeated["estimated_usd"] / repeated["runs"],
                     "seconds": sorted(r["total_stage_latency_ms"] for r in repeated["results"])[repeated["runs"] // 2] / 1000},
        "benchmark": [{"Model": m["model"], "Answers": f"{m['captured']} of {m['attempted']}", "Exact quotations": f"{m['exact']} of {m['candidates']}",
                       "False alarms": f"{m['false_positive']} of {m['negative_controls']}", "Median time": f"{m['median_ms'] / 1000:.1f} s",
                       "Cost per 100 cases": f"${m['estimated_usd']:.3f}"} for m in benchmark["models"]],
    }
