"""Compare persisted workflow runs."""
from __future__ import annotations

from typing import Any, Dict, List

from services.usage_metrics_service import list_workflow_runs


def numeric_metrics(run: Dict[str, Any]) -> Dict[str, float]:
    metrics = run.get("metrics") or {}
    result: Dict[str, float] = {}
    for key, value in metrics.items():
        if isinstance(value, bool):
            continue
        if isinstance(value, (int, float)):
            result[key] = float(value)
    for key in ["latency_ms", "input_bytes", "output_bytes", "source_count"]:
        if isinstance(run.get(key), (int, float)):
            result[key] = float(run[key])
    return result


LOWER_IS_BETTER = ("unsupported", "missing", "latency", "weak", "error", "blocked", "stale", "risk")
HIGHER_IS_BETTER = ("support", "precision", "recall", "coverage", "completeness", "rewrite_rate")


def _direction(metric: str, delta: float | None) -> str:
    """Judge a change only when the metric has a clear better direction."""
    if delta is None:
        return "not comparable"
    if delta == 0:
        return "unchanged"
    lower = metric.lower()
    if any(token in lower for token in LOWER_IS_BETTER):
        return "improved" if delta < 0 else "regressed"
    if any(token in lower for token in HIGHER_IS_BETTER):
        return "improved" if delta > 0 else "regressed"
    return "changed"


def compare_runs(run_a: Dict[str, Any], run_b: Dict[str, Any]) -> List[Dict[str, Any]]:
    a = numeric_metrics(run_a)
    b = numeric_metrics(run_b)
    rows: List[Dict[str, Any]] = []
    for metric in sorted(set(a) | set(b)):
        av, bv = a.get(metric), b.get(metric)
        comparable = av is not None and bv is not None
        change = round(bv - av, 2) if comparable else None
        rows.append({
            "metric": metric,
            "run_a": av,
            "run_b": bv,
            "delta": change,
            "delta_pct": round((bv - av) / av * 100, 2) if comparable and av else None,
            "direction": _direction(metric, change),
        })
    return rows


def latest_run_comparison(limit: int = 50) -> Dict[str, Any]:
    """Compare the two latest runs of the same workflow."""
    runs = list_workflow_runs(limit=limit)
    newest: Dict[str, Dict[str, Any]] = {}
    for run in runs:
        workflow = run.get("workflow", "")
        if workflow in newest:
            newer = newest[workflow]
            return {"available": True, "workflow": workflow, "run_a": run, "run_b": newer, "comparison": compare_runs(run, newer)}
        newest[workflow] = run
    return {"available": False, "reason": "Two runs of the same workflow are required for comparison.", "runs": runs, "comparison": []}
