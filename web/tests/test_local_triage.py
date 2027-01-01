import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

import local_triage  # noqa: E402


class TriageTest(unittest.TestCase):
    def test_disjoint_and_metrics(self):
        r = local_triage.evaluate()
        self.assertFalse(set(local_triage.TRAIN_FIELDS) & set(local_triage.TEST_FIELDS))
        self.assertEqual(r["test_n"], 60)
        self.assertEqual(sum(sum(row.values()) for row in r["matrix"].values()), 60)
        self.assertLessEqual(r["selective_correct"], r["covered"])
        self.assertEqual(local_triage.predict(r["model"], "zzzzzz"), (None, 0.0, 0.0))


if __name__ == "__main__":
    unittest.main()
