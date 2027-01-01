# ERP Intelligence MCP 0.8

An AI agent can find why an invoice was rejected and preview a fix. A person decides. All data is fictional, and no tool can write or approve.

[Try it](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/mcp/) · [Requirements](https://github.com/MarKFigueiredo/ai-product-intelligence-suite/blob/main/docs/ERP_MCP_PRD.md)

## Run it

Needs Node.js 22 or later.

```sh
npm ci
npm test
npm run benchmark
npm start
```

In your MCP client, use the command `node` with the absolute path of `src/server.mjs`.

## Tools

| Purpose | Tools |
|---|---|
| Invoices | `search_invoices`, `get_invoice`, `validate_invoice`, `explain_rejection`, `detect_duplicate_invoice`, `prepare_correction` |
| Other ERP areas | `list_receivables`, `list_payables`, `get_ledger`, `reconcile_bank`, `list_inventory`, `list_purchase_orders` |
| About the server | `get_audit_history`, `get_capabilities` |
| Fixed fictional cases, on the hosted server | `evaluate_accounting_control`, `evaluate_erp_demo` |

`prepare_correction` returns a preview. Approval exists only on the web page, and changes only the fictional invoice in that browser. The hosted server keeps no history.

## Invoice checks

- Required fields, and currency from a configured list
- Portuguese tax number: nine digits with a valid check digit. Demo customers use `DEMO-PT-00` numbers, so no real company appears.
- Total equals net plus VAT, and VAT matches the rate of the tax code, with one cent of tolerance
- Same number for the same customer

`explain_rejection` suggests a value only when the invoice's amounts support it. The VAT rates are those of mainland Portugal. These are simplified rules, not certified invoicing and not tax advice.

## Hosted server

Deploy `src/hosted.mjs`, `src/core.mjs` and `src/adapter.mjs`. It answers one request at a time and keeps no session.

- Supports MCP 2026-07-28 and, through `initialize`, 2025-11-25, 2025-06-18 and 2025-03-26. Unknown versions are refused. The local server uses the official SDK 1.x, which supports the older versions.
- Anyone who reaches the endpoint can list the tools. Only the owner can call them.
- The host must set the `oai-authenticated-user-*` headers itself and remove any that arrive from outside.

## Accounting controls and ERP evidence

- **Controls:** bank matching, journal balance, and invoice against order and receipt. There are 16 scenarios, each with 8 amounts, so 128 automatic variants.
- **Evidence:** fictional records of seven ERPs in one format, with the source field of each value and the missing ones marked.

## ERP connectors

A second local server, `npm run connectors`, has read-only connectors for Sage X3, Sage Intacct, Business Central, Dynamics 365 Finance, SAP S/4HANA, NetSuite and Oracle Fusion. Each one makes one fixed request; Sage Intacct can read one customer invoice, one supplier bill or one journal header. Real data is off by default. They have only been tested with prepared answers, not with a real account. [Setup](docs/connectors.md)

## Tests

`npm test` covers the local server, the hosted protocol, the rules and the connectors. `npm run benchmark` runs 36 checks, each of a different behaviour. They do not test an AI model or a real ERP.

The agent tasks have only been tested with prepared answers. No result with a real model has been published.

## Not built

A tested connection to a real ERP, company accounts and roles, approval outside the page, and a permanent record.
