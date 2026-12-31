import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parents[1]))

import paired_review as pr  # noqa: E402


class PairedReviewTest(unittest.TestCase):
    def test_matched_cases_only(self):
        def item(key,seconds):
            return {"id":key,"source":[],"reference":[],"candidates":[],"candidate_decisions":[],
                    "missed_reference_ids":[],"review_seconds":seconds}
        base={"suite":"synthetic-obligation-100-v1","items":[item("a",10),item("b",5),item("c",50)]}
        def meta(model,case):
            return {"model":model,"version":"v","case":case,"candidate_count":0,"gold_ids":[]}
        mapping={"a":meta("A","1"),"b":meta("B","1"),"c":meta("B","2")}
        r=pr.compare(base,base,mapping)
        self.assertEqual(r["pairs"][0]["paired_cases"],1)
        self.assertEqual(r["pairs"][0]["unpaired_b"],1)
        self.assertEqual(r["pairs"][0]["metrics"]["review_seconds"]["mean_delta"],-5)
        self.assertFalse(r["routing_eligible"])
    def test_bootstrap(self):
        self.assertEqual(pr.bootstrap([2,2,2])["percentile_95"],[2,2])


if __name__=="__main__":
    unittest.main()
