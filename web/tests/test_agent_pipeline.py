import hashlib
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

import agent_pipeline as agent  # noqa: E402
import synthetic_corpus as corpus  # noqa: E402


class AgentTests(unittest.TestCase):
    def setUp(self):
        raw = agent.BENCHMARK.read_bytes()
        self.fixture = json.loads(raw)
        self.sha = hashlib.sha256(raw).hexdigest()
        self.models = {r: "mock-model" for r in ("extract", *agent.ROLES)}

    def extraction(self, model, key):
        p = self.fixture["source"][0]
        return {"schema": 1, "protocol": agent.PROTOCOL, "benchmark_sha256": self.sha,
                "candidates": [{"claim": "Valid claim", "paragraph": p["id"], "quote": p["text"]},
                               {"claim": "Unsupported", "paragraph": p["id"], "quote": "Invented"}]}

    def invoke(self, model, key, role, source, obligations, prior):
        if role == "qa":
            self.assertIn("requirements", prior)
        if role == "challenger":
            self.assertIn("qa", prior)
        return {"role": role, "model": model, "version": "mock-snapshot",
                "rows": [{"obligation_id": o["id"], "paragraph": o["paragraph"], "quote": o["quote"],
                          "text": "Test stub, not executed",
                          "finding": "concern" if role == "challenger" else "proposal"} for o in obligations]}

    def test_pipeline_grounding_and_human_gate(self):
        report = agent.orchestrate(self.models, "unused", self.extraction, self.invoke)
        self.assertEqual(len(report["eligible"]), 1)
        self.assertEqual(len(report["excluded"]), 1)
        self.assertEqual(len(report["stages"]), 3)
        self.assertEqual(report["status"], "blocked_findings_require_review")
        self.assertFalse(report["release_authorized"])

    def test_changed_lineage_blocks_downstream(self):
        def bad(*args):
            result = self.invoke(*args)
            result["rows"][0]["quote"] = "Altered"
            return result
        report = agent.orchestrate(self.models, "unused", self.extraction, bad)
        self.assertEqual(report["failed_role"], "requirements")
        self.assertEqual(report["stages"], [])
        self.assertFalse(report["release_authorized"])

    def test_no_candidate_blocks_without_model_calls(self):
        def empty(model, key):
            result = self.extraction(model, key)
            result["candidates"] = []
            return result
        def not_called(*args):
            self.fail("No downstream invocation permitted")
        report = agent.orchestrate(self.models, "unused", empty, not_called)
        self.assertEqual(report["status"], "blocked_no_grounded_candidates")

    def test_no_finding_still_requires_review(self):
        def clean(model, key):
            result = self.extraction(model, key)
            result["candidates"] = result["candidates"][:1]
            return result
        def no_concern(*args):
            result = self.invoke(*args)
            if result["role"] == "challenger":
                result["rows"][0]["finding"] = "no_concern"
            return result
        report = agent.orchestrate(self.models, "unused", clean, no_concern)
        self.assertEqual(report["status"], "human_review_required")
        self.assertFalse(report["release_authorized"])

    def test_prompt_has_no_gold_or_keys(self):
        body = agent.role_payload("mock", "requirements", self.fixture["source"], [], {})
        self.assertFalse(body["store"])
        self.assertNotIn("gold", json.loads(body["input"][1]["content"]))
        self.assertTrue(body["text"]["format"]["strict"])


class CorpusTests(unittest.TestCase):
    def test_corpus_structure(self):
        suite = corpus.generate()
        cases = suite["cases"]
        self.assertEqual(len(cases), 100)
        self.assertEqual(len({c["id"] for c in cases}), 100)
        self.assertEqual(len({c["source"][0]["text"] for c in cases}), 100)
        self.assertEqual(len({c["family"] for c in cases}), 10)
        self.assertEqual(sum(not c["gold"] for c in cases), 20)
        self.assertEqual(sum(len(c["gold"]) for c in cases), 90)
        self.assertEqual(suite, corpus.generate())

    def test_literal_citation_no_semantic_claim(self):
        case = corpus.generate()["cases"][0]
        metrics = corpus.check_candidates(case, [{"paragraph": "P1", "quote": case["source"][0]["text"]},
                                                   {"paragraph": "P1", "quote": "fabrication"}])
        self.assertEqual(metrics["exact_citations"], 1)
        self.assertEqual(metrics["semantic_review"], "pending")


if __name__ == "__main__":
    unittest.main()
