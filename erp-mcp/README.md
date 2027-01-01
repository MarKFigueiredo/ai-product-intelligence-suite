# ERP Intelligence MCP 0.5

Fictional accounting integration with a portable rules engine, local MCP stdio server, hosted MCP JSON-RPC endpoint and interactive browser sandbox. No production ERP credentials or writes. The owner-only Work site has an optional paid model lab with shared quota.

## Run locally

```sh
npm ci
npm test
npm run benchmark
npm start
```

Configure an MCP client with command `node` and the absolute path to `src/server.mjs`. The server exposes fourteen tools: search, get, validate, explain rejection, detect duplicate, prepare correction, audit history and capabilities, plus receivables, payables, ledger, reconciliation, inventory and purchase orders. The correction tool returns a dry-run, never an approval token or a write.

The website's separate human-click workflow can apply or reject proposals **only to session-local fictional data**. Posted invoices, unresolved validation issues, conflicting changes and replayed approvals are blocked. Reset discards the session. Audit history in the hosted stateless MCP is empty by design.

## Hosting

Deploy `src/hosted.mjs` together with `src/core.mjs` and `src/adapter.mjs` as a stateless MCP endpoint. Calls require the platform-authenticated user ID and the configured owner email. Discovery and tool listing contain public schema metadata only. Never expose the handler on a host that allows callers to spoof identity headers. The browser demo runs the same core locally; the static assets are `web/index.html`, `web/mcp.css`, `web/app.mjs` deployed as app.js and `src/core.mjs` deployed as core.js.

## Limits

The rules are fictional structural checks, not a complete tax or accounting validator. Connecting a real ERP requires a vendor-supported API, credential storage, tenant/RBAC enforcement, idempotency, rate limits, an independently authenticated approval channel, durable audit and integration tests. No real adapter is configured.

## Evaluation

`npm run benchmark` executes 106 deterministic synthetic regression checks across search, validation, dry-run, safety and human governance. This measures tool behavior, not LLM quality or real ERP accuracy. The website can execute and export the same benchmark. The standalone repository is the canonical MCP source; the portfolio retains deployed web copies. 

## Agent Lab and scope

Ten fixed tasks exercise model tool selection and argument accuracy; a separate model request summarizes only a validated tool result. The host must authorize the owner, validate origin, and reserve the shared quota before executing. The standalone adapter denies unconfigured tenants and restricts reader/reviewer tools. This is a fixed synthetic tenant, not a fully provisioned multi-tenant ERP. Model semantic quality requires human review. Tests use mock provider responses unless explicitly run through the Work site. Browser saving is opt-in and limited to fictional totals, tax codes and currency; restoration replays decisions and recreates audit timestamps.

## Enterprise ERP connectivity

Seven bounded vendor read contracts and a separate local MCP connector server are available. See [onboarding and configuration](docs/connectors.md). Run `npm run connectors` to expose connector readiness and opt-in sample reads. The Work site only returns connectivity metadata; all real-data reads are disabled by default and no credentials are included. Sage X3 public demo access is separate from customer connections.

### Canonical evidence (v0.6)
Open the Evidence Lab to explore all seven synthetic connector projections, field provenance, review findings and human dispositions. Local evaluate_erp_demo is safe by default; read_erp_evidence requires explicit real-data opt-in. Work returns metadata only. Business Central has server-side OAuth client credentials support; other provider tokens remain externally managed. See [connector setup](docs/connectors.md).

### Accounting Controls Lab (v0.7)
Three synthetic control families, 16 scenario types and 128 regression variants. Includes exact currency minor units, explicit exceptions, evidence IDs, human disposition and export. The new fixed MCP tool evaluate_accounting_control is synthetic-only; real Sage Intacct AR/AP/GL header reads are separate and disabled by default.
