import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
import adjudication  # noqa: E402
import study  # noqa: E402


class StudyTest(unittest.TestCase):
    def test_counterbalance_and_blinding(self):
        def report(cohort):
            return {"suite": study.VERSION, "protocol": "human-crossover-v1",
                    "cohort": cohort, "records": [
                        {"case": c, "arm": a, "seconds": 1, "candidates": []}
                        for c, a in study.assignments(cohort)]}
        a, b = report("A"), report("B")
        self.assertEqual(len(a["records"]), 20)
        self.assertNotEqual(a["records"][0]["arm"], b["records"][0]["arm"])
        self.assertNotEqual(dict(study.assignments("A")), dict(study.assignments("B")))
        with tempfile.TemporaryDirectory() as d:
            output = Path(d) / "capture"
            study.convert([a, b], output)
            packet, mapping = adjudication.packet(output)
            self.assertEqual(len(packet["items"]), 40)
            self.assertEqual({m["model"] for m in mapping.values()}, {"manual", "literal_assisted"})
            self.assertNotIn("arm", packet["items"][0])
        a["records"].pop()
        with self.assertRaises(ValueError):
            study.validate(a)


if __name__ == "__main__":
    unittest.main()
