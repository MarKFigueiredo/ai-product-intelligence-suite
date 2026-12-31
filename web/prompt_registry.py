"""Versioned prompt records and conservative evidence-based model selection.

Never treats simulated, unadjudicated or incomplete run metrics as routing proof.
"""
import hashlib
import json

from agent_pipeline import ROLES, role_payload
from evaluate_llm import request_payload

REGISTRY_VERSION = "1.0.0"


def registry():
    records = {}
    extraction = request_payload("MODEL", {"source": []})
    for role, payload in [("extract", extraction), *((r, role_payload("MODEL", r, [], [], {})) for r in ROLES)]:
        content = {"role": role, "instruction": payload["input"][0]["content"],
                   "schema": payload["text"]["format"]["schema"], "version": REGISTRY_VERSION}
        encoded = json.dumps(content, sort_keys=True, ensure_ascii=False).encode()
        records[role] = {**content, "sha256": hashlib.sha256(encoded).hexdigest()}
    return records


def choose_model(evaluations, role, benchmark, prompt_hash, max_latency, max_cost=None, min_support=0.9, min_cases=20):
    """Select only from independently reviewed, comparable real-run summaries.

    Monetary cost is optional and must be measured/validated by the caller.
    Returns no selection if constraints cannot be evidenced; never calls an API.
    """
    if role not in registry() or prompt_hash != registry()[role]["sha256"]:
        raise ValueError("Unknown prompt version.")
    eligible = []
    for r in evaluations:
        if (r.get("role") != role or r.get("benchmark") != benchmark or r.get("prompt_sha256") != prompt_hash
                or r.get("mode") != "api-import" or r.get("independently_reviewed") is not True
                or r.get("complete") is not True):
            continue
        model, version = r.get("model"), r.get("version")
        n, support, latency = r.get("cases"), r.get("support_rate"), r.get("median_latency_ms")
        cost = r.get("mean_cost")
        if not isinstance(model, str) or not model.strip() or not isinstance(version, str) or not version.strip():
            continue
        if type(n) is not int or n < min_cases or type(support) not in (int, float) or not min_support <= support <= 1:
            continue
        if type(latency) not in (int, float) or not 0 <= latency <= max_latency:
            continue
        if max_cost is not None and (type(cost) not in (int, float) or not 0 <= cost <= max_cost):
            continue
        eligible.append(r)
    if not eligible:
        return {"decision": "abstain", "reason": "No comparable independently reviewed model meets the constraints."}
    eligible.sort(key=lambda r: (-r["support_rate"], r["median_latency_ms"], r["model"], r["version"]))
    chosen = eligible[0]
    return {"decision": "recommend", "model": chosen["model"], "version": chosen["version"],
            "prompt_sha256": prompt_hash, "reason": "Highest supported rate among eligible models; latency breaks ties.",
            "automatic_execution": False}


if __name__ == "__main__":
    print(json.dumps(registry(), indent=2, ensure_ascii=False))
