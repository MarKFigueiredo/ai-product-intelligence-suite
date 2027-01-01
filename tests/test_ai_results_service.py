from services.ai_results_service import load_ai_results


def test_ai_results_match_the_published_facts():
    results = load_ai_results()
    facts = open("web/public/product/facts.js", encoding="utf-8").read()
    search, repeated = results["search"], results["repeated"]
    assert f'"keywords":{search["keywords"]},"semantic":{search["semantic"]},"total":{search["total"]}' in facts
    assert f'"passed":{repeated["passed"]},"runs":{repeated["runs"]}' in facts
    assert 0 < repeated["usd_per_run"] < 0.02
    assert len(results["benchmark"]) == 2
