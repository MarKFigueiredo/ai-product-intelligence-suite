import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parents[1]))

import literal_baseline as lb  # noqa: E402


class BaselineTest(unittest.TestCase):
    def test_structural_only(self):
        r=lb.evaluate()
        self.assertEqual(r["cases"],100)
        self.assertEqual(r["exact_citations"],r["candidate_count"])
        self.assertEqual(r["semantic_review"],"pending")
        self.assertFalse(r["routing_authorized"])


if __name__=="__main__":
    unittest.main()
