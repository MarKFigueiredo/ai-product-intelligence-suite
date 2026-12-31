import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

import run_corpus as runner  # noqa: E402


class RunnerTests(unittest.TestCase):
    def test_stratified_schedule(self):
        plan = runner.schedule(["a", "b"], 10, 4)
        self.assertEqual(len(plan), 20)
        self.assertEqual(len({case["family"] for case, _ in plan}), 10)
        self.assertEqual(plan, runner.schedule(["a", "b"], 10, 4))

    def test_budget_and_failed_runs(self):
        def fake(model, key, case):
            if model == "b":
                raise ValueError("Do not retain " + key)
            return {"version": "fixture-only", "latency_ms": 10, "candidates": [],
                    "usage": {"total_tokens": 1}}
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "run"
            with self.assertRaises(ValueError):
                runner.capture(["a", "b"], 10, 4, 19, out, "secret-key", fake)
            self.assertFalse(out.exists())
            r = runner.capture(["a", "b"], 10, 4, 20, out, "secret-key", fake)
            self.assertEqual(len(r["records"]), 20)
            self.assertEqual(sum(row["status"] == "captured" for row in r["records"]), 10)
            saved = (out / "manifest.json").read_text()
            self.assertNotIn("secret-key", saved)
            self.assertEqual(json.loads(saved), r)


if __name__ == "__main__":
    unittest.main()
