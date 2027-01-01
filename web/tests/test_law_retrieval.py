import hashlib
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from run_law_retrieval_benchmark import (  # noqa: E402
    article_ranking,
    fuse,
    gain_interval,
    rank_of,
    rerank,
    summarise,
)


class LawRetrievalTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((ROOT / "benchmark/results/law_retrieval.json").read_text())
        self.questions = ROOT / "benchmark/real_law_retrieval/questions.json"

    def test_published_numbers_follow_from_the_rows(self):
        self.assertEqual(self.data["summary"], json.loads(json.dumps(summarise(self.data["rows"]))))

    def test_questions_did_not_change_after_the_run(self):
        self.assertEqual(self.data["questions_sha256"], hashlib.sha256(self.questions.read_bytes()).hexdigest())
        self.assertEqual([r["id"] for r in self.data["rows"]], [q["id"] for q in json.loads(self.questions.read_text())["questions"]])

    def test_rankings(self):
        items = [{"article": 1}, {"article": 1}, {"article": 2}, {"article": 3}]
        self.assertEqual(article_ranking([1, 5, 3, 0], items), [1, 2])
        self.assertEqual(fuse([1, 2, 3], [3, 1, 2])[0], 1)
        self.assertEqual(rerank([1, 2, 3], [3, 2, 1]), [3, 2, 1])
        self.assertIsNone(rank_of([1, 2], [9]))
        self.assertEqual(gain_interval([1, None], [1, None]), [0, 0])


if __name__ == "__main__":
    unittest.main()
