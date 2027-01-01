import copy
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

import adjudication  # noqa: E402
import llm_study as ls  # noqa: E402


class LLMStudyTest(unittest.TestCase):
    def test_matched_capture_and_reconciliation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = []
            for c in ls.design()["cases"]:
                f = c["id"] + ".json"
                fixture = {"id": ls.VERSION + ":" + c["id"], "source": c["source"]}
                run = {"mode": "api-import", "model": "mock", "version": "test-version",
                       "benchmark": fixture["id"], "benchmark_sha256": ls.digest(fixture),
                       "prompt_sha256": hashlib.sha256(ls.PROMPT.encode()).hexdigest(),
                       "latency_ms": 120, "candidates": []}
                (root / f).write_text(json.dumps(run))
                records.append({"case_id": c["id"], "model": "mock", "version": "test-version",
                                "file": f, "status": "captured"})
            (root / "manifest.json").write_text(json.dumps({"suite": ls.VERSION, "records": records}))
            packet, _ = ls.prepare(root, "mock", "test-version")
            reports = [{"cohort": cohort, "suite": ls.VERSION, "protocol": ls.PROTOCOL,
                        "capture_sha256": packet["capture_sha256"], "records": [
                            {"case": c, "arm": "llm_assisted" if a == "literal_assisted" else a,
                             "seconds": 2 if a == "literal_assisted" else 3, "candidates": []}
                            for c, a in ls.assignments(cohort)]} for cohort in ("A", "B")]
            ls.reconcile(root, "mock", "test-version", reports, root / "combined")
            blind, mapping = adjudication.packet(root / "combined")
            self.assertEqual(len(blind["items"]), 60)
            self.assertEqual({m["model"] for m in mapping.values()}, {"manual", "llm_assisted", "raw_llm"})
            timing = json.loads((root / "combined/draft-timing.json").read_text())["summary"]
            self.assertEqual(timing["mean_assisted_minus_manual_seconds"], -1)
            bad = copy.deepcopy(reports)
            bad[0]["capture_sha256"] = "wrong"
            with self.assertRaises(ValueError):
                ls.reconcile(root, "mock", "test-version", bad, root / "bad")
            records.pop()
            (root / "manifest.json").write_text(json.dumps({"suite": ls.VERSION, "records": records}))
            with self.assertRaises(ValueError):
                ls.prepare(root, "mock", "test-version")


if __name__ == "__main__":
    unittest.main()
