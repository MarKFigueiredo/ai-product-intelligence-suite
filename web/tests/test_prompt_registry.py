import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

import prompt_registry as pr  # noqa: E402


class RegistryTests(unittest.TestCase):
    def test_hash_and_roles(self):
        r = pr.registry()
        self.assertEqual(set(r), {"extract", "requirements", "qa", "challenger"})
        self.assertEqual(r, pr.registry())
        self.assertEqual(len({x["sha256"] for x in r.values()}), 4)

    def test_route_abstain_and_rank(self):
        h = pr.registry()["extract"]["sha256"]
        base = {"role": "extract", "benchmark": "test", "prompt_sha256": h, "mode": "api-import",
                "independently_reviewed": True, "complete": True, "cases": 25, "support_rate": .95,
                "median_latency_ms": 100, "version": "v1", "model": "a"}
        args = ("extract", "test", h, 200)
        self.assertEqual(pr.choose_model([dict(base, mode="simulation")], *args)["decision"], "abstain")
        self.assertEqual(pr.choose_model([base], *args, max_cost=.1)["decision"], "abstain")
        self.assertEqual(pr.choose_model([base, dict(base, model="b", support_rate=.97)], *args)["model"], "b")


if __name__ == "__main__":
    unittest.main()
