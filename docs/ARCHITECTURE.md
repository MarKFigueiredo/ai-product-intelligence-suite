# Architecture

One product, offered in two forms: a website for a quick look and for your own text, and a Python app with file upload and deeper analysis. Both use the same wording rules and the same version number.

```mermaid
flowchart LR
    V[Visitor] --> W[Website<br>static pages]
    V --> S[Python app<br>Streamlit]
    O[Owner, signed in] --> L[Live AI Lab]
    W --> R[Rules in the browser<br>pipeline.js]
    S --> E[Rule engine<br>Python services]
    S -. "Demo Mode off,<br>own key" .-> AI[OpenAI API]
    L --> API[Server<br>ai-runtime.mjs]
    API --> Q[(Quota, history,<br>law index)]
    API --> AI
    R --- X[Shared examples<br>benchmark/sentence_rules.json]
    E --- X
```

A visitor's text on the website never leaves the browser. In the Python app it reaches the Streamlit server and, in Demo Mode, goes no further.

## What happens in a live run

```mermaid
flowchart TD
    A[Fixed fictional source] --> S[Search: BM25]
    S --> X[1 · Extract obligations]
    X --> G{Does the source<br>only allow it?}
    G -- yes --> B[Blocked]
    G -- no --> R[2 · Requirements<br>with pass/fail criteria]
    R --> T[3 · Positive, negative<br>and exception tests]
    T --> C[4 · Challenger]
    C --> K[Compare with<br>the known answer]
    K --> H[(History: measurements,<br>never text)]
```

After each agent, fixed rules check that quotations exist in the source, that IDs did not change and that the output is complete. If a rule fails, the agent gets one more attempt with the larger model, at most twice per run. The feedback names the broken rule and never the known answer.

## What happens with a question about the AI Act

```mermaid
flowchart LR
    Q[Question] --> E[Embedding]
    E --> N[8 closest passages<br>of 519]
    N --> M[Model ranks them<br>and answers]
    M --> C{Exact quotation?}
    C -- yes --> P[Shown with its article]
    C -- no --> D[Removed]
```

## What happens when an agent uses the ERP tools

```mermaid
flowchart LR
    G[AI agent] --> M[MCP server<br>16 tools]
    M --> A[Role check]
    A --> R[Rules and<br>fictional data]
    R --> P[Cause and<br>previewed fix]
    P --> H{A person<br>decides}
    H -- approve --> S[Fictional invoice changes<br>in this browser]
    H -- reject --> N[Nothing changes]
```

The decision exists only on the web page. The MCP server has no tool for it.

## Where things are

| Folder | Content |
|---|---|
| `app.py`, `ui/`, `modules/` | Python app: pages and workflows |
| `services/` | Rule engine, search, citation checks, exports, usage data |
| `web/public/`, `web/private/` | The two published sites. They are the same product; the second adds the owner's Live AI Lab. |
| `web/server/` | Live AI server, migrations and tests |
| `web/*.py` | Benchmarks, review tools and page generators |
| `benchmark/`, `scripts/` | Test data, measured results and the scripts that produce them |
| `erp-mcp/` | Source of the ERP MCP. `web/erp_mcp_sync.py` copies it to the sites and the server. |
| `portfolio/` | Home pages of the portfolio |

## Access and security

| Risk | Control | Test |
|---|---|---|
| A stranger spends the budget | Only one account can call the server; the origin is checked | `test-ai-runtime.mjs` |
| Too many runs | Quota in the database, reserved before the provider is called | `test-ask-law.mjs`: 20 requests at once, 8 accepted |
| Instructions hidden in a text | Sources are marked as information, and output must match a strict schema | `test-reference-check.mjs` |
| Invented evidence | Every quotation is compared with the source | `test-ask-law.mjs`, `test-rag-routing.mjs` |
| An agent changes an invoice | No tool can write or approve; posted invoices are locked | `erp-mcp/test/` |
| The agent changes something that nobody asked for | Each change must be in the request or follow from the invoice's amounts (`scope.mjs`) | `agent.test.mjs` |
| The agent answers with an invented number or ID | The answer is not shown | `agent.test.mjs` |
| A stranger runs the ERP agent | Same owner check, origin check and quota as the other runs | `test-erp-agent.mjs` |
| The provider fails | One retry for temporary errors; the index continues where it stopped | `test-history-retry.mjs`, `test-ask-law.mjs` |
| Private text in the history | Only measurements are stored | `test-history-retry.mjs` |

Both sites are public addresses. "Private" in the second address is only a name: nothing on those pages is secret, and access is controlled by the server alone. The server trusts the sign-in headers of its host, so the host must set them itself.

Not included: company accounts, roles, encrypted storage on a server, and audit records that cannot be changed. Roles in the Python app are simulated.

## Publishing

The sites are built from `main`. `web/release-files.json` lists every file with its SHA-256, and CI rejects a pull request with an outdated list. See [`web/README.md`](../web/README.md).
