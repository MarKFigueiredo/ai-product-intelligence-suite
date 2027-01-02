# Install, run and publish

## Requirements

- Python 3.12
- Node.js 22, only for the web tests and the live AI server
- An OpenAI API key, only to call AI models

## Run the Python app

```bash
git clone https://github.com/MarKFigueiredo/ai-product-intelligence-suite.git
cd ai-product-intelligence-suite
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

The app opens at `http://localhost:8501` in Demo Mode: fixed rules, no key and no cost.

To use a model, set the key in your environment and turn Demo Mode off in the sidebar:

```bash
export OPENAI_API_KEY=...        # never commit it
```

`OPENAI_MODEL` and `OPENAI_EMBEDDING_MODEL` change the default models.

## Run the website

The pages are static files:

```bash
python -m http.server 8000 -d web/public
```

Open `http://localhost:8000/product/`. The Live AI Lab needs the server below.

## Run the tests

```bash
python -m pytest -q
python -m ruff check .
for t in web/server/test-*.mjs; do node "$t"; done
node web/tests/regression.js && node web/tests/pipeline.js
python web/release_files.py --check
python web/product_facts.py --check
```

`.github/workflows/` has the full list. The tests call no AI model and cost nothing.

## Set up the Live AI Lab

`web/server/ai-runtime.mjs` exports `api(request, env)` for a host with a SQLite-compatible database, such as the one behind the published site.

1. Apply the migrations in order: `0000_ai_quota.sql`, `0001_ai_runs.sql`, `0002_law_vectors.sql`.
2. Set these values on the server:

| Name | Purpose |
|---|---|
| `OPENAI_API_KEY` | Secret. Never sent to the browser. |
| `AI_ALLOWED_EMAIL` | The only account that can start a run |
| `AI_ENABLED` | `true` to allow runs |
| `DB` | Database binding |

3. Send every `/api/ai/*` request to `api`. The host must set the `oai-authenticated-user-*` headers itself and remove any that arrive from the browser. Without that, anyone could claim to be the owner.
4. Open the lab and choose **Prepare the search** once. It costs less than $0.01.

Limits: 8 runs a day, 60 a month, and $0.12 reserved for each run before the provider is called. Also set a spending limit in the OpenAI account.

## Measure the AI models

These commands are billable and need your own key.

```bash
# Repeat the four-agent example (about $0.05 for 10 runs)
node web/server/repeat-runs.mjs --fixture product --runs 10 --output /tmp/repeat-product.json --send-fictional-benchmark

# Models of other providers on 100 fictional cases
python web/multi_provider.py corpus --models openai:MODEL_A anthropic:MODEL_B --limit 100 --max-calls 200 --output-dir run1 --send-fictional-benchmark
```

To publish a new result, copy it to `web/server/repeat-product.json` and run:

```bash
node web/server/live-runs-page.mjs
python web/product_facts.py
python scripts/ai_results_doc.py
python web/release_files.py
```

More commands are in [`web/README.md`](../web/README.md).

## Change the ERP MCP

Edit only `erp-mcp/`, then copy it to the sites and the server:

```bash
python web/erp_mcp_sync.py
python web/release_files.py
```

CI fails if a copy is different. The sites need `erp-hosted.mjs` at `/mcp`, with the same sign-in headers as `/api/ai/*`.

## Change the version

1. Edit `VERSION` and add an entry at the top of `CHANGELOG.md`.
2. Run `python web/product_facts.py` and `python web/release_files.py`.

The tests fail if the app, the README, the sites and the changelog show different versions.
