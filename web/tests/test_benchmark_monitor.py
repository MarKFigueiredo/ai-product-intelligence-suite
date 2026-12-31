import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parents[1]))

import benchmark_monitor as bm  # noqa: E402


class MonitorTest(unittest.TestCase):
    def test_incomplete_and_exact_regression(self):
        row={"status":"captured","prompt_sha256":"a","candidate_count":1,"exact_citations":1,
             "empty_reference":False,"abstained":False,"latency_ms":10,"version":"v"}
        baseline={("m","C001"):row}
        result=bm.compare(baseline,baseline,1)
        self.assertEqual(result["models"][0]["status"],"structural_checks_clear")
        self.assertFalse(result["routing_authorized"])
        self.assertEqual(bm.compare(baseline,baseline)["models"][0]["status"],"investigate")
        candidate={("m","C001"):dict(row,exact_citations=0)}
        self.assertIn("exact_citation_rate_declined",bm.compare(baseline,candidate,1)["models"][0]["flags"])


if __name__=="__main__":
    unittest.main()
