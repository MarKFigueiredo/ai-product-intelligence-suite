# System overview

Turns a regulation into requirements and tests, and keeps the sentence each one came from. It is a portfolio case study, not a commercial product.

## The workflow

| Step | You get |
|---|---|
| 1 · Interpret the rules | Obligations with their exact source sentence, for you to accept or reject |
| 2 · Define and test | Requirements with pass/fail criteria, tickets, positive and negative tests |
| 3 · Check the message | Promises the product cannot keep, with safer wording |
| 4 · Investigate problems | A timeline of who did what, with the evidence |
| 5 · Decide and export | What still blocks the release, and the full record |

If the source changes, later decisions need a new review.

## The website and the Python app

Both show the same version and use the same [wording rules](../benchmark/sentence_rules.json).

| | Website | Python app |
|---|---|---|
| Try it with your own text | Yes | Yes |
| Five-step workflow | Yes | Yes; the decision record is part of each step |
| Your own project with saved decisions | Yes, in your browser | Yes, in the session |
| Upload PDF, compare two versions of a document | No | Yes |
| Real AI models | Live AI Lab, owner only | With your own OpenAI key |
| Supporting pages: lineage, approvals, connectors, usage | No | Yes, behind a switch |

## What is real and what is simulated

| Part | Status | Detail |
|---|---|---|
| Rules that find obligations | Real | Fixed rules. No AI model. |
| Checks of quotations, tests and claims | Real | Code |
| Four-agent runs | Real model | OpenAI, in the Live AI Lab. Recorded runs are public. |
| Questions about the EU AI Act | Real model | Search by meaning, a model that answers, and a check of every quotation |
| ERP tools and invoice checks | Real | Code on fictional data, not connected to an ERP. See the [ERP MCP requirements](ERP_MCP_PRD.md). |
| ERP agent | Real model, small test | 7 of 8 fixed tasks passed on 2 January 2027, one run each. The newer version is not measured yet. |
| Benchmarks | Real model | Fictional cases and a public law |
| Proposals and scores in the guided demo | Simulated | Written in advance, to show a mistake |
| Example incident and customer | Simulated | Fictional |
| Roles and approvals in the Python app | Simulated | They show the behaviour; they are not access control |
| Jira, GitHub and Slack | Prepared | Files you can send. Live sending needs your own credentials. |
| Company accounts, encrypted storage, permanent audit record | Not built | See [ARCHITECTURE.md](ARCHITECTURE.md#access-and-security) |

## Other domains

The rules were also tried on the [Swiss QR-bill](SWISS_QR_BILL_SECOND_DOMAIN_CASE.md) and on the EU AI Act. A [payments playbook](COMPANION_PLAYBOOKS.md) is a separate course project and not part of the product.
