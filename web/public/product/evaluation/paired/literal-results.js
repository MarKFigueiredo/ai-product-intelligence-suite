window.LITERAL_BASELINE = {
  "schema": 1,
  "suite": "synthetic-obligation-100-v1",
  "method": "literal must sentence baseline, not LLM",
  "cases": 100,
  "candidate_count": 80,
  "exact_citations": 80,
  "empty_reference_false_positive_cases": 0,
  "nonempty_reference_abstention_cases": 0,
  "semantic_review": "pending",
  "routing_authorized": false,
  "note": "May omit exceptions in neighboring sentences or merge multiple obligations. Literal citation precision does not establish semantic completeness."
};
const baseline=window.LITERAL_BASELINE;document.getElementById("literal-metrics").textContent=baseline.cases+" synthetic cases · "+baseline.candidate_count+" literal candidates · "+baseline.exact_citations+" exact citations. Semantic review pending.";