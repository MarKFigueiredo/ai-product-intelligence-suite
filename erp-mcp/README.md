# ERP Intelligence MCP 0.9

An AI agent finds why an invoice was rejected and previews a fix. A person decides. All data is fictional, and no tool can write or approve.

**[Try the demo](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/mcp/)**, with no account and nothing to install.

![The demo shows that the tax code is unknown, and that VAT of 78.54 is 23% of 341.46, so the code should be PT-IVA23](docs/rejected-invoice.png)

## Why

A rejected invoice stops billing until someone finds the cause. An AI agent can shorten that search, but a finance team needs to see the evidence and keep control of the records. This project shows one way to do both, through MCP (Model Context Protocol), the open standard that lets AI agents use external tools.

## One example

The agent calls `explain_rejection` for `INV-003`. This is part of the answer:

```json
{
  "field": "tax_code",
  "observed": "UNKNOWN",
  "evidence": "VAT 78.54 is 23.0% of net 341.46",
  "expected": "PT-IVA23"
}
```

It then calls `prepare_correction` with that code. The invoice does not change:

```json
{
  "before": { "tax_code": "UNKNOWN" },
  "after": { "tax_code": "PT-IVA23" },
  "status": "dry_run",
  "approval_required": true,
  "real_write": false
}
```

## What is real

| Part | State |
|---|---|
| Server, invoice checks and controls | Working code, with automated tests |
| Invoices and accounting data | Fictional |
| Connectors for 12 ERP and accounting systems | Bounded read contracts tested with fixtures; CargoWise uses an outbound export gateway |
| AI agent | One small test with a real model: 7 of 8 tasks passed, with an older version |
| Connection to a real ERP, company accounts, permanent record | Not built |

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
- **Evidence:** fictional records from 12 ERP and accounting systems in one format, with the source field of each value and missing fields marked.

## ERP connectors

A second local server, `npm run connectors`, has read-only connectors for Sage X3, Sage Intacct, Business Central, Dynamics 365 Finance, SAP S/4HANA, NetSuite and Oracle Fusion. Each one makes one fixed request; Sage Intacct can read one customer invoice, one supplier bill or one journal header. Real data is off by default. They have only been tested with prepared answers, not with a real account. [Setup](docs/connectors.md)

## Tests

`npm test` covers the local server, the hosted protocol, the rules and the connectors. `npm run benchmark` runs 38 checks, each of a different behaviour. They do not test an AI model or a real ERP.

## The agent, with a real model

The agent in the owner's website uses OpenAI models on fictional data. Two rules protect it, and neither knows the right answer:

- **Before the ERP:** a correction can only contain what the user asked for, or a value that the invoice's own amounts support.
- **Before the user:** an answer with a number or an ID that is not in the request or in the results is not shown.

These rules are part of the agent. Another MCP client does not have them, because the server does not see the user's request. There, the preview shows each change and a person must check it.

There are 120 tasks: 20 in the words of a user, and 20 basic ones written in five ways. First result, 2 January 2027: 7 of 8 basic tasks passed, one run each, with an older version. [How we measure](docs/agent-evaluation.md)

## More

[Requirements and decisions](https://github.com/MarKFigueiredo/ai-product-intelligence-suite/blob/main/docs/ERP_MCP_PRD.md) · [How we measure the agent](docs/agent-evaluation.md) · [Connector setup](docs/connectors.md)

The same code is in two places: [its own repository](https://github.com/MarKFigueiredo/erp-intelligence-mcp) and the `erp-mcp` folder of the [AI Product Intelligence Suite](https://github.com/MarKFigueiredo/ai-product-intelligence-suite), which also has the website.

Built by [Marco Figueiredo](https://www.linkedin.com/in/marcoafigueiredo/), product manager, with AI coding tools. The code of ERP Intelligence MCP has the [MIT license](LICENSE).
