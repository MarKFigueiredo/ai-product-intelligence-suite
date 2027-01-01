# ERP Intelligence MCP 0.3

Fictional accounting integration with a portable rules engine, local MCP stdio server, hosted MCP JSON-RPC endpoint and interactive browser sandbox. No paid model calls, ERP credentials or production writes.

## Run locally

```sh
npm ci
npm test
npm run benchmark
npm start
```

Configure an MCP client with command `node` and the absolute path to `src/server.mjs`. The server exposes eight tools: search, get, validate, explain rejection, detect duplicate, prepare correction, audit history and capabilities. The correction tool returns a dry-run, never an approval token or a write.

The website's separate human-click workflow can apply or reject proposals **only to session-local fictional data**. Posted invoices, unresolved validation issues, conflicting changes and replayed approvals are blocked. Reset discards the session. Audit history in the hosted stateless MCP is empty by design.

## Hosting

Deploy `src/hosted.mjs` together with `src/core.mjs` as a stateless MCP endpoint. Calls require the platform-authenticated user ID and the configured owner email. Discovery and tool listing contain public schema metadata only. Never expose the handler on a host that allows callers to spoof identity headers. The browser demo runs the same core locally; the static assets are `web/index.html`, `web/mcp.css`, `web/app.mjs` deployed as app.js and `src/core.mjs` deployed as core.js.

## Limits

The rules are fictional structural checks, not a complete tax or accounting validator. Connecting a real ERP requires a vendor-supported API, credential storage, tenant/RBAC enforcement, idempotency, rate limits, an independently authenticated approval channel, durable audit and integration tests. No real adapter is configured.

## Evaluation

`npm run benchmark` executes 100 deterministic synthetic regression checks across search, validation, dry-run, safety and human governance. This measures tool behavior, not LLM quality or real ERP accuracy. The website can execute and export the same benchmark. The standalone repository is the canonical MCP source; the portfolio retains deployed web copies. 
