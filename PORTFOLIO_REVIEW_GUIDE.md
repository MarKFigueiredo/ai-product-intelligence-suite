# Review guide

## In 2 minutes

1. Open the [website](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/) and change the text on the home page. Try a sentence with *may* and one with *must*.
2. Look at the [real run that failed](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/live-runs/) and what changed after it.

## In 10 minutes

3. Follow the [90-second demo](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/#guided): a scripted model invents an obligation and a person rejects it.
4. Choose **Turn this into a project** and take your own sentence to a test.
5. Read [the results](docs/AI_RESULTS.md) and [what has not been proven](VALIDATION_LIMITATIONS.md).

## In 30 minutes

| If you work in | Look at |
|---|---|
| AI | [Architecture](docs/ARCHITECTURE.md), [`ai-runtime.mjs`](web/server/ai-runtime.mjs) and its tests, [search comparison](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/evaluation/retrieval/) |
| Product | [Product strategy](PRODUCT_STRATEGY.md), [example case](HERO_CASE_STUDY.md), [failure modes](docs/ERROR_TAXONOMY_FAILURE_MODES.md) |
| Quality | [Negative tests](docs/NEGATIVE_TEST_COVERAGE_POLICY.md), [when a source changes](docs/STALENESS_AND_LINEAGE_POLICY.md) |
| Engineering | [Installation](docs/INSTALL.md), `.github/workflows/`, `web/server/test-*.mjs` |
| Compliance | [What is real and simulated](docs/SYSTEM_OVERVIEW.md), [evaluation on real law](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/evaluation/legislation/) |
