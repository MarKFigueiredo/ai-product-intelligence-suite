import copy
import json
import sys
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB))
from review_sample import FULL, TARGETS, agree, build  # noqa: E402


def complete(packet, support="supported"):
    done = copy.deepcopy(packet)
    for item in done["items"]:
        item["candidate_decisions"] = [{"index": i, "support": support, "action": "accept", "rationale": "x"} for i in range(len(item["candidates"]))]
        item["review_seconds"] = 5
    return done


class ReviewSampleTest(unittest.TestCase):
    def test_sample_is_current_blind_and_untouched(self):
        packet = build()
        full = {i["id"]: i for i in json.loads(FULL.read_text())["items"]}
        self.assertEqual(len({i["id"] for i in packet["items"]}), 30)
        self.assertEqual(len({json.dumps(i["source"]) for i in packet["items"]}), 30)
        for target in TARGETS:
            self.assertEqual(json.loads(target.read_text()), packet)
        self.assertTrue(all(full[i["id"]] == i for i in packet["items"]))
        self.assertNotIn("gpt-", json.dumps(packet))

    def test_agreement(self):
        a = complete(build())
        b = copy.deepcopy(a)
        item = next(i for i in b["items"] if i["candidates"])
        item["candidate_decisions"][0]["support"] = "unsupported"
        result = agree(a, b)["output"]
        self.assertEqual(len(result["disagreements"]), 1)
        self.assertLess(result["agreement"], 1)
        self.assertIsNone(agree(a, a)["output"]["kappa"])
        with self.assertRaises(ValueError):
            agree(a, build())
        b["items"][0]["source"][0]["text"] = "changed"
        with self.assertRaises(ValueError):
            agree(a, b)


if __name__ == "__main__":
    unittest.main()
