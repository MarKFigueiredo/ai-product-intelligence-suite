import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
import compare_models  # noqa: E402


class ComparisonTests(unittest.TestCase):
    def test_schedule_balanced_and_repeatable(self):
        models = ["one", "two", "three"]
        first = compare_models.plan(models, 3, 12)
        self.assertEqual(first, compare_models.plan(models, 3, 12))
        for repeat in range(1, 4):
            self.assertCountEqual([m for r, m in first if r == repeat], models)
        with self.assertRaises(ValueError):
            compare_models.plan(["one", "one", "three"], 3, 12)

    def test_capture_counts_and_failure(self):
        raw = compare_models.BENCHMARK.read_bytes()
        benchmark = json.loads(raw)
        paragraph = benchmark["source"][0]
        def fake(model, key):
            if model == "two":
                raise ValueError("sensitive exception: " + key)
            return {"schema": 1, "benchmark": benchmark["id"],
                    "benchmark_sha256": hashlib.sha256(raw).hexdigest(),
                    "protocol": compare_models.PROTOCOL, "version": model + "-snapshot",
                    "model": model, "mode": "api-import", "latency_ms": 23,
                    "usage": {"total_tokens": 10},
                    "candidates": [{"claim": "test", "paragraph": paragraph["id"], "quote": paragraph["text"]},
                                   {"claim": "test", "paragraph": paragraph["id"], "quote": "invented"}]}
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "new"
            report = compare_models.capture(["one", "two", "three"], 2, 1, out, "secret-key", fake)
            records = report["runs"]
            self.assertEqual(len(records), 6)
            self.assertEqual(sum(r["status"] == "captured" for r in records), 4)
            self.assertEqual(len(list(out.glob("run-*.json"))), 4)
            self.assertTrue(all(r["exact_citation_rate"] == .5 for r in records if r["status"] == "captured"))
            self.assertNotIn("secret-key", (out / "manifest.json").read_text())
            with self.assertRaises(FileExistsError):
                compare_models.capture(["one", "two", "three"], 1, 1, out, "secret-key", fake)


if __name__ == "__main__":
    unittest.main()
