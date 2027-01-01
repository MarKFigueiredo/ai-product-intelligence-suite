import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).parents[1]))

import adjudication as a  # noqa: E402


class ReviewTest(unittest.TestCase):
    def test_fabricated_quote_is_unsafe_even_if_marked_supported(self):
        item = {"id": "x", "source": [{"id": "P1", "text": "The system must validate invoices."}],
                "reference": [], "candidates": [{"paragraph": "P1", "quote": "Invented"}],
                "candidate_decisions": [{"index": 0, "support": "supported", "action": "accept", "rationale": "test"}],
                "missed_reference_ids": [], "review_seconds": 1}
        base = {"suite": a.VERSION, "items": [item]}
        mapping = {"x": {"model": "a", "version": "v", "candidate_count": 1, "gold_ids": []}}
        model = a.score(base, base, mapping)["models"][0]
        self.assertEqual(model["unsafe_accepted"], 1)
        self.assertEqual(model["unsupported_accepted"], 0)
        self.assertEqual(model["invalid_citations"], 1)
        self.assertEqual(model["supported_exact"], 0)

    def test_scoring_and_incomplete_rejection(self):
        item={"id":"x","source":[],"reference":[],"candidates":[{"text":"x"}],
              "candidate_decisions":[{"index":0,"support":"unsupported","action":"accept","rationale":"reviewed"}],
              "missed_reference_ids":[],"review_seconds":10}
        base={"suite":a.VERSION,"items":[item]}
        mapping={"x":{"model":"a","version":"v","candidate_count":1,"gold_ids":[]}}
        result=a.score(base,base,mapping)
        self.assertEqual(result["models"][0]["unsupported_accepted_rate"],1)
        self.assertFalse(result["routing_eligible"])
        wrong=copy.deepcopy(base)
        wrong["items"][0]["candidate_decisions"]=[]
        with self.assertRaises(ValueError):
            a.score(wrong,base,mapping)
        wrong=copy.deepcopy(base)
        wrong["items"][0]["candidates"]=[]
        with self.assertRaises(ValueError):
            a.score(wrong,base,mapping)


if __name__=="__main__":
    unittest.main()
