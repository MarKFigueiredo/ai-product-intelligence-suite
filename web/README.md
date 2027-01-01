# Web release source
The two directories represent the independently hosted public portfolio and work workspace. Public builds must never include private files. Use the approved main commit before publishing. From a clean checkout of the approved main commit, run:
```sh
python web/release_manifest.py --edition public --commit <approved-sha> --output /tmp/public-release
python web/release_manifest.py --edition private --commit <approved-sha> --output /tmp/private-release
```
Copy only the edition's project directory (and product shared stylesheet if applicable) to the matching Sites checkout, preserving other products. Verify hashes against the release manifest. Publish through Sites, verify the actual configured audience for each workspace, then verify every correction. The Sites hosting checkout is separate: this script generates a reproducible payload; it does not claim to implement automatic publishing.

## Automatic Sites releases
The release contract is designed for a GitHub main-only webhook to reconcile
Sites against approved `main` commits. Automatic publication must be enabled
and verified separately; do not assume it is active. It reads `web/release-files.json` and every listed blob from the same
immutable commit, checks the SHA-256 and length, and deploys the public and
private editions separately using Sites' supported source/publish workflow.
Never use a pull-request branch or a browser-side GitHub token. Preserve the configured access policy. Both sites were public at the 2026-12-31
checkpoint; never treat browser-local work as an owner-only workspace. A failed validation leaves the last verified deployment
in place and alerts the owner. Each deployment records its source commit.
For every web change, run:
```sh
python web/release_files.py
python web/release_files.py --check
```
Include the updated inventory in the same commit; no deployment from an unmerged branch.

## Web 1.05 — evidence-first product workflow
- Canonical portfolio: guided SAF-T demo, case study, link to browser-local Work mode, and secondary Streamlit link.
- The guided reference proposals and scores are **simulated**, not LLM completions or calibrated model probabilities. Work uses a locally executable English/Portuguese rule extractor with exact source offsets and rule-strength scores.
- Accepting a grounded obligation proposes an editable requirement draft and acceptance criteria. Confirming a requirement enables QA mapping. A passed QA test requires a human-entered evidence reference; mapping alone is not test execution.
- Each source edit invalidates all prior reviews and downstream links, even if an old quote still occurs. Obligation edits invalidate requirement confirmation and requirement edits invalidate QA mappings. Existing records remain available for explicit re-review.
- The planning gates check current accepted source links, confirmed requirements, mapped QA, failed or blocked tests and claim wording. They do not constitute legal approval or release certification.
- Browser-local Work mode does not send source text to a model or API. Older encrypted backups preserve content but records without revision metadata require re-review.
- Run `node web/tests/regression.js` and `node web/tests/pipeline.js`, then regenerate/check the release inventory before publishing.

## Web 1.06 — Model Evaluation Lab
Open `product/evaluation/` in either published edition. The fixed fictional
benchmark is byte-hashed and protocol-versioned, with six reference items.
Compare manual extraction, literal baseline, two deliberately flawed simulated
profiles, and optionally imported API outputs. Humans adjudicate original scope,
exact citations, corrections, rejection and reference mappings. Coverage counts
distinct fully supported and exactly cited reference items, not corrected claims.
History persists aggregate metrics locally (up to 100 runs per origin); detailed
reviews can be exported before starting another run. Timing measures elapsed
wall time, not controlled productivity. No live model results are fabricated.

Optional real API integration (Python 3.10+ standard library; use a model ID
available on your OpenAI API account that supports Structured Outputs):
```sh
python web/evaluate_llm.py --model MODEL_ID --output run.json --send-fictional-benchmark
```
Set OPENAI_API_KEY in your environment, not source code or a browser. The runner
only sends the new fictional specification, not the existing SAF-T case or
work projects; it uses the OpenAI Responses API with store=false and structured
outputs. Provider usage is billed separately. Run again with a different model
and import both JSON files; provider-reported model snapshot and measured API
latency are recorded. The browser does not authenticate imported provenance.
No API calls are made automatically. Do not treat this toy benchmark as
generalised performance evidence.

Regression checks:
```sh
node web/tests/regression.js
node web/tests/pipeline.js
node web/tests/evaluation.js
python web/tests/test_evaluate_llm.py
python web/release_files.py
python web/release_files.py --check
```

## Repeated benchmark capture (P0)

Run the identical frozen fictional input on three model IDs available on your
account, with a reproducible randomized order within each repetition:

```sh
python web/compare_models.py --models MODEL_A MODEL_B MODEL_C --repetitions 3 --seed 20261231 --output-dir evaluation-capture --send-fictional-benchmark
```

This authorizes nine billable requests; no automatic retries and no submissions
of work data. Each successful run is an importable Evaluation Lab JSON. The
manifest records all attempted runs, provider-reported model version, latency,
token counts (when provided), candidate count and literal citation rate. Failed
runs are counted and retained, without raw provider errors or credentials.
The directory must be new. Empty outputs have an undefined citation rate,
not a perfect score. Model snapshots can vary during repeated execution.

Before seeing model identities, have reviewers adjudicate the shuffled candidate
sets against the same source and gold reference; use consistent semantic scope
criteria and retain explicit rationales. Compare fully supported rate, distinct
reference coverage, correction/rejection, timing and token counts. Do not equate
literal quote overlap with precision, or tokens with monetary cost. For cost,
apply verified provider prices valid on the run date. For a manual baseline,
give the same source to reviewers without model output, randomize assignment,
and distinguish drafting time from review time. Do not present this six-item
fictional fixture as a representative or independent evaluation.

No live results are supplied by this capture tooling. Local contract tests:
```sh
python web/tests/test_compare_models.py
```

## Agent pipeline and extended evaluation corpus

The optional four-role pipeline invokes extraction, requirements, QA drafts and
adversarial review on the fixed fictional export benchmark. Separate model IDs
can be selected for each role; all four use the OpenAI Responses endpoint
currently. This does **not** make live requests from the public website.

```sh
python web/agent_pipeline.py --extract-model MODEL_A --requirements-model MODEL_B --qa-model MODEL_B --challenger-model MODEL_C --output agent-run.json --send-fictional-benchmark
```

Set OPENAI_API_KEY locally; this explicitly authorizes up to four billable API
calls. The report retains original extraction, accepted literal lineage for
review, excluded candidates, stage provenance, usage and errors by stage.
Every stage must preserve the original obligation ID, paragraph and exact quote.
Unknown/duplicate IDs, altered citations or failed stages stop the pipeline.
Challenger findings and excluded candidates block progression. Even a clean
trace is **not** a release approval; semantic coverage, requirements and test
quality require human review. A QA stub is never a passed test. The extraction
object can be saved separately and imported into the existing Evaluation Lab
for human adjudication. There is no provider claim of semantic correctness.

`web/synthetic_corpus.py` generates 100 fictional cases across 10 scenario
families, 90 author-written reference items and 20 no-obligation controls.
Includes exceptions, conditions, negation, multiple obligations, numeric
constraints, optional language and prompt-injection distractors. Cases are
template-related, not 100 independent real-world records; do not aggregate
them as evidence of general performance. The mechanical check records citation
presence and abstention only. Real provider runs and independent human adjudication remain pending.

```sh
python web/tests/test_agent_pipeline.py
```

### Run the extended corpus

Start with ten cases (one per family) and three available model IDs. The
runner randomizes model order per case, and the explicit call budget prevents
accidental expansion. A full 100-case, three-model run makes up to 300
billable calls. No live results are supplied here.

```sh
python web/run_corpus.py --models MODEL_A MODEL_B MODEL_C --limit 10 --max-calls 30 --output-dir corpus-capture --send-fictional-benchmark
```

Only source paragraphs are sent, never gold items. Per-case response and
manifest records include version, usage when returned, measured latency,
literal citation counts and abstention indicators. Failures are retained and
not automatically retried. The corpus schema is distinct from the existing
six-item Evaluation Lab fixture; it is not directly importable there.
Semantic precision/recall, support and human decisions require adjudication
against the case references. No provider pricing or legal correctness is inferred.

## Web 1.08 — Agent Playground

Open `product/playground/` in either edition. Four scripted fictional profiles demonstrate intact structural lineage, overbroad scope, fabricated citations, and a downstream quote alteration that blocks further steps. The browser independently checks exact lineage, stage order and completeness, and never authorizes release. Imported agent pipeline JSON is inspected locally; it does not authenticate provider provenance or perform semantic validation. No keys are accepted and no LLM is called by the site. Review rationale and decisions can be exported as a local dossier. The QA entries are drafts, not executed tests. The 100-case corpus remains a separate evaluation fixture.

Run `node web/tests/agent_playground.js` in addition to the existing release checks.

## Multi-provider evaluation and observability

Version 1.09 adds optional OpenAI Responses, Anthropic Messages (structured tool
envelope only; never executed) and Google Gemini generateContent JSON adapters.
Set the selected provider keys only in the local environment:
OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY. Select supported model IDs
available in your accounts; structured output support varies by model.
Explicit consent permits only the synthetic fixtures and per-role outputs,
not user project data. Provider retention policies and charges differ.

```sh
python web/multi_provider.py agents --extract-model openai:MODEL_A --requirements-model anthropic:MODEL_B --qa-model google:MODEL_C --challenger-model openai:MODEL_A --output agent-run.json --send-fictional-benchmark
python web/multi_provider.py corpus --models openai:MODEL_A anthropic:MODEL_B google:MODEL_C --limit 10 --max-calls 30 --output-dir cross-provider-capture --send-fictional-benchmark
```

The agents command permits up to four calls; the corpus supports at most 300
with an explicit budget. No automatic retries, endpoint overrides or fallback.
The local runner blocks HTTP redirects, incomplete/refused responses, wrong
structured envelopes and invalid evidence lineage. Telemetry records request
and structured output hashes, provider/model, returned version, latency, usage
and sanitized failure type. Token definitions differ across providers: no
cross-provider total or monetary costs are inferred. Exact quote rates do not
measure semantic support. Corpus control abstention is a structural signal,
and different attempted case sets are not directly comparable.

Import an agent trace or corpus manifest into Agent Playground to inspect the
telemetry and aggregate literal-quote metrics. Imported provenance is not
authenticated. No API credentials, browser-side live calls or real results
are supplied by this release. Contract and cross-provider orchestration tests
use mocked HTTP transport. Live provider integration remains to be validated.

Official API references:
- https://platform.claude.com/docs/en/api/messages/create
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
- https://ai.google.dev/api/generate-content
- https://ai.google.dev/gemini-api/docs/structured-output

## Prompt registry and evidence-based routing

`python web/prompt_registry.py` exports the four current role instructions,
schemas, version and stable SHA-256 fingerprints. The routing function
`choose_model` only recommends a model from complete, independently reviewed
real-run summaries on the same benchmark, role and prompt hash, satisfying
explicit support, case-count and latency constraints and optional measured cost
bounds. It abstains on simulation, missing evidence or insufficient quality.
This is advisory selection, not automatic live routing. Registry history is
tracked by Git; no graphical prompt editing or automatic rollback exists yet.
The reviewer summary is a caller-provided contract, not independently
authenticated by the software.

### Human adjudication of captured corpus runs

Generate a blinded packet: `python web/adjudication.py CAPTURE_DIR blind-review.json`. The reviewer supplies a decision for each zero-based candidate index (support: supported/over_scope/unsupported, action: accept/reject/correct, nonempty rationale), missed reference IDs and elapsed review seconds. Score with `python web/adjudication.py CAPTURE_DIR reviewed-metrics.json --review blind-review.json`. Preserve the original captured folder. The scoring rejects altered candidate inputs and incomplete reviews, reports counts and rates by model/version, and does not attest reviewer identity or enable routing. No actual human reviews are fabricated.

### Matched-case comparison
After blinded adjudication, run `python web/paired_review.py CAPTURE_DIR blind-review.json paired-results.json`. This compares only identical case IDs for each model/version pair; reports excluded cases, B-minus-A differences and descriptive paired bootstrap intervals for unsupported accepted candidates, missed reference items, review time and candidate count. It rejects duplicate cases per model/version, does not authenticate reviewers, and cannot authorize routing. Synthetic families are correlated; intervals are not production statistical guarantees.

### P0 full-provider capture and P1 structural regression checks
For a complete 100-case multi-provider capture with two explicitly selected models (200 API calls, billable): `python web/multi_provider.py corpus --models openai:MODEL_A anthropic:MODEL_B --limit 100 --max-calls 200 --output-dir run1 --send-fictional-benchmark`. Supply API credentials locally by environment variables, never in the browser or repository. Repeat under the same prompt and corpus versions to run `python web/benchmark_monitor.py run1 run2 regression.json`. It validates matched captures, recalculates exact citation counts and flags regressions or incomplete samples. Structural checks are not semantic review and never authorize production routing.

### Browser-blinded review and non-LLM baseline
Open the paired evaluation's `review/` page to import a packet generated by `web/adjudication.py`, enter candidate-level labels and rationale, check missed references and download checkpoints or completed review JSON. Packet contents are not sent from the page. Timing is elapsed wall-clock review time (interruptions included). The scorer verifies immutable source/candidate inputs against original captures. `python web/literal_baseline.py --out web/literal_baseline_results.json` reproduces the non-LLM literal comparator on all 100 synthetic cases. Exact quotations are not semantic correctness; no model performance is fabricated.

### Counterbalanced manual versus literal-assisted study
Open `product/evaluation/study/`. Two different participants complete cohorts A/B
with opposing arm assignments for the same 20 cases (one of each scenario family
per arm). The rule-assisted arm supplies editable literal suggestions, not LLM
results. No gold answers are rendered. Drafting elapsed time includes interruptions.
Export both complete reports and run `python web/study.py --reports cohort-A.json
cohort-B.json --output human-capture`; independently adjudicate the capture using
the existing blinded-review workflow. Draft timing is stored separately from
adjudication time. The protocol is a small counterbalanced pilot, not a population
productivity estimate; participant/order effects remain. No actual human results
or real-model results have been collected.

### Actual-model / human crossover comparison
Use a full captured corpus from one provider/model snapshot, then run
`python web/llm_study.py CAPTURE --model PROVIDER:MODEL --version RETURNED_VERSION --output packet.json`.
Both participants import that same file in the existing study. No API credentials
or participant data leave the page. The CLI validates the fixed source fingerprint,
prompt fingerprint, capture mode and returned version; imported provenance is not
authenticated. Reconcile complete cohorts with the same command plus
`--reports cohort-A.json cohort-B.json --output three-arm-capture`. The output
contains 60 blinded items (manual, raw LLM, human corrected LLM) and separate
drafting and API latency summaries. Use the existing independent adjudication
and paired comparison. No measured human productivity or live provider metrics
are claimed until actual runs and reviews exist.

### Independent citation gate
Human semantic support labels do not override literal citation failures. The
blinded scorer now independently recalculates exact citation validity, counts
unsafe acceptance (invalid citation or semantic non-support), and reports
joint supported/exact rate. Paired comparisons report unsafe accepts and
invalid citations separately. Older paired reports remain viewable but their
new fields are unavailable until re-scored; none authorizes automatic routing.

## Known-answer checks and repeatability

Each fixed example in the Live AI Lab has a correct answer written in advance (`REFERENCE` in `web/server/ai-runtime.mjs`). Fixed rules compare every run with it. The answer is never sent to the model.

To measure how often the result repeats, run the same example several times with your own key. The calls are billable and do not count towards the site quota:

```
OPENAI_API_KEY=... node web/server/repeat-runs.mjs --fixture product --runs 10 --output web/server/repeat-product.json --send-fictional-benchmark
node web/server/live-runs-page.mjs
python web/release_files.py
```

The second command adds the results to the public page of recorded runs.

### History, retries and monitoring

- **History.** Apply `web/server/0001_ai_runs.sql` after `0000_ai_quota.sql`. Each run from the Live AI Lab stores its measurements, never the text of the model. `GET /api/ai/history` is limited to the site owner.
- **Retries.** An agent gets one more attempt if its output breaks a fixed rule or the provider call fails, with at most two retries per run. The feedback describes the broken rule and never the known answer.
- **Weekly monitor.** `.github/workflows/live-model-monitor.yml` runs two examples five times a week. It is off until you set the repository variable `LIVE_MONITOR` to `true` and the secret `OPENAI_API_KEY`. Commit a first report as `web/server/repeat-product.json` or `web/server/repeat-litigation.json` to give it a baseline. It fails when the pass rate falls by 40 points or more.

### Search on the AI Act and independent review

`scripts/run_law_retrieval_benchmark.py` compares search methods on the full English text of the AI Act. The questions were frozen before the first run. After a new run, use `python web/law_retrieval_page.py` and `python web/release_files.py`.

The blind review page has a 30-output sample for a second person. When two people have finished, `python web/review_sample.py agree A.json B.json` shows how often they agree and lists every disagreement.
