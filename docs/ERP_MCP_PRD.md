# ERP Intelligence MCP: product requirements

Version 0.9 · 2 January 2027 · Marco Figueiredo

Version 0.8 makes ERP Intelligence MCP prove one thing well: an AI agent can explain why an invoice was rejected and propose a fix, and a person decides. It keeps the accounting controls and ERP connectors of versions 0.5 to 0.7, and adds no new ones. It corrects weak invoice checks, removes claims that do not hold up, and puts one complete case at the top of the page.

## Problem and users

A rejected invoice stops billing until someone finds the cause. An AI agent could shorten that search, but finance teams will not let it change ERP records without evidence and control.

This is a working assumption from ERP delivery experience. No user interviews have tested it yet.

| User | What they need |
|---|---|
| Billing or finance analyst | See why an invoice was rejected and what value its own amounts support |
| Finance reviewer | Compare before and after, then approve or reject |
| ERP product or integration lead | Connect an agent to an ERP without giving it write access |
| Head of AI or Head of Product reviewing this portfolio | Understand the value in two minutes and check every claim |

## The case the product must show

Invoice INV-003 is rejected because its tax code is unknown.

1. **Rejected.** The invoice shows net 341.46, VAT 78.54 and total 420.00 EUR, with tax code `UNKNOWN`.
2. **Cause.** The check names the field. It also shows that the VAT is 23% of the net amount.
3. **Proposed fix.** The tool proposes `PT-IVA23` and validates it again. Nothing is written.
4. **Human decision.** A person approves or rejects.
5. **Record.** The decision appears in the session's history.

A wrong fix must fail in the same flow. `PT-IVA13` stays blocked because 13% of the net amount is not 78.54.

## Scope

| In version 0.8 | Not in version 0.8 |
|---|---|
| Invoice checks, one complete case, honest claims | New ERP modules |
| Current and older versions of the MCP protocol | New connectors, or a connection to a real ERP |
| Tests of the agent's route on the website's server | Approval by users with company accounts |
| Fictional data only | Certified invoicing or tax advice |

## Requirements

### Version 0.8: fixes and the complete case

| ID | Requirement | Accepted when |
|---|---|---|
| R1 | Invoice checks use currency, tax number, total and VAT | `ZZZ`, a tax number with a wrong check digit, a total that is not net plus VAT, and a wrong VAT rate are all blocked |
| R2 | The product suggests only what the invoice supports | INV-003 gets `PT-IVA23`; INV-006, with no tax number, gets no suggestion |
| R3 | The page opens with the complete case | A visitor can go from rejection to record, and can also see a wrong fix being stopped |
| R4 | The server respects the MCP protocol | Version 2026-07-28 and three older versions work; `1999-01-01` is refused with the list of supported versions |
| R5 | Every check tests a different behaviour | A test fails if two checks differ only in their numbers |
| R6 | Claims match the product | Tool counts come from the code, source links open for everyone, and pages say who can run a model and which connectors are untested |
| R7 | Every pull request tests the full path | Tests cover the agent's route, copies match the source, and no high-severity vulnerability is accepted |

### Version 0.9: proof with a real model

| ID | Requirement | Accepted when |
|---|---|---|
| R8 | Tasks sound like a user and do not name the tool | Done: 20 tasks, including 5 that need two tools and 5 that the agent should refuse |
| R9 | The answer cannot change the facts | Done: every number and ID exists in the request or in the tool results, or the answer is not shown. This does not prove that the sentence is right |
| R14 | The agent changes only what was asked | Done: each change must be in the request or follow from the invoice's amounts. The rule works without the expected answer of a test |
| R10 | Results with real models are public | Open: 20 tasks, 3 times each, on two models, with every failure and the raw files. Only eight earlier runs exist |
| R11 | Invoice rules go deeper | Regional VAT rates, reasons for exemption, credit notes and number sequence, each with a source and a test |

R10 needs 120 runs. The website allows 60 a month, so it uses the separate command `npm run evaluate` with the owner's key.

### Later

| ID | Requirement | Starts when |
|---|---|---|
| R12 | One of the seven read-only connectors works with a real ERP test environment | R10 meets its targets and a vendor or customer provides access |
| R13 | Approval with company accounts, roles and a permanent record | R12 works and a real reviewer has tested the flow |

## Success measures

These targets are proposals. Only the first has a result.

| Measure | Target | Today |
|---|---|---|
| Checks of rules and controls | All pass | 38 of 38 |
| Right tool and values, on the R8 tasks | At least 90% | Not measured. On eight basic tasks, before R14: 7 of 8 |
| Changes made without a person's approval | 0 | Not measured with a model; no tool can write |
| Wrong numbers shown in a summary | 0 | Not measured |
| Reviewers who can say, after two minutes, what the agent cannot do | 4 of 5 | Not measured |

## Risks

| Risk | Response |
|---|---|
| Visitors read the demo as tax-certified software | The page says that data is fictional and rules are simplified |
| The suggested code fits the amounts but is legally wrong | A person decides, and the evidence is shown beside the suggestion |
| An agent follows instructions hidden in invoice text | Tool results are marked as data, and no tool can approve or write |
| Seven connectors look like seven working integrations | Pages say that none has been tested with a real account |
| The demo grows into many shallow modules | No new module or connector before R10 is published |

## Open decisions

- **Two repositories, decided on 2 January 2027.** The code stays in this repository and in its own public one, [erp-intelligence-mcp](https://github.com/MarKFigueiredo/erp-intelligence-mcp), which is easier to show. Changes start in `erp-mcp/` and go to the other in the same release.
- **Which ERP comes first for R12?** Recommendation: Sage X3. The connector exists, and it matches the author's certification experience. It needs access to a test environment.
- **Who tests the flow?** Three to five finance or ERP people are needed. The [test guide](ERP_USER_TEST.md) is ready.
