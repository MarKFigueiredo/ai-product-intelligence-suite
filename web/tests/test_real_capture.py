import json
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[1]


class RealCaptureTest(unittest.TestCase):
    def test_published_capture_integrity(self):
        report = json.loads((ROOT / "real_run_20270101.json").read_text())
        self.assertFalse(report["automatic_promotion"])
        self.assertEqual(report["semantic_review"], "pending")
        for edition in ("public", "private"):
            asset = ROOT / edition / "product/playground/real-run.js"
            captured = json.loads(asset.read_text().removeprefix("window.REAL_RUN=").strip().removesuffix(";"))
            self.assertEqual(report, captured)
        self.assertEqual(len(report["runs"]), 4)
        for i in (0, 2):
            a, b = report["runs"][i:i+2]
            self.assertEqual(a["model"], b["model"])
            self.assertEqual(a["case_ids"], b["case_ids"])
            self.assertEqual(a["prompt"], "Original")
            self.assertEqual(b["prompt"], "Revised")
            self.assertEqual(a["captured"], a["attempted"])
            self.assertEqual(b["captured"], b["attempted"])


if __name__ == "__main__":
    unittest.main()
