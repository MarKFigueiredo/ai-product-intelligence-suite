# Changelog

The website, the Python app and this repository share one version number. Between 1.05 and 1.09 only the website changed its number, and this repository still said 1.04.

## 1.13 — 2 January 2027

**A clearer front page**
- The portfolio page now says who made it, has links to LinkedIn and GitHub, and starts with the main project, ERP Intelligence MCP.
- Each project shows one measured result instead of a drawing of its screen.
- "How I work" is shorter, in plain language, and uses an error of the ERP agent as its example.
- Links to the portfolio now show a title and a picture when they are shared.
- The tools and the results did not change.

## 1.12 — 2 January 2027

**ERP Intelligence MCP 0.9** ([requirements](docs/ERP_MCP_PRD.md))
- First result with a real model: 7 of 8 fixed tasks passed, one run each. The [page](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/mcp/#measured) shows the error.
- The agent can no longer change something that nobody asked for. Before, only the expected answer of the test stopped this. Now a rule compares each change with the request and with the invoice's amounts.
- An answer with a number or an ID that is not in the data is not shown.
- The agent can use more than one tool, and can refuse a request.
- 20 harder tasks in the words of a user. Five need more than one tool, and the agent should refuse five.
- A command runs the tasks with your own key, keeps every failure and stops at a spending limit.
- A preview leaves out values that the invoice already has, and warns when the currency changes.
- Shorter page, and a [guide for user tests](docs/ERP_USER_TEST.md).
- Not measured yet: this version of the agent with a real model.

## 1.11 — 1 January 2027

**ERP Intelligence MCP 0.8** ([requirements](docs/ERP_MCP_PRD.md))
- The page follows one rejected invoice from the cause to a person's decision. A wrong fix is stopped.
- Invoice checks now use the currency, the tax number's check digit, net plus VAT, and the VAT rate. Version 0.4 accepted the currency `ZZZ` and the tax number `x`.
- The product suggests only values that the invoice's own amounts support.
- 36 different checks replace 106 cases that were mostly repeats.
- The server supports MCP 2026-07-28 and three older versions, and refuses unknown ones.
- Tests cover the agent's route on the server, CI compares the copies with the source, and a vulnerable library was updated.
- Versions 0.5 to 0.7 added read-only connectors for seven ERPs, accounting controls and one format for ERP evidence. The pages now say that none has been tested with a real account.
- Not measured in this version: the agent with a real model.

## 1.10 — 1 January 2027

**Easier to understand**
- The home page reads your own text at once and shows obligations, advice, permissions and test ideas.
- Both websites have the complete product, including your own project. The second adds only the owner's Live AI Lab.
- Numbered steps replace module names. Decisions take one click and a reason.
- The Python app starts with the same example and shows results of real models.

**AI**
- Questions about the EU AI Act: search by meaning, a model that ranks and answers, and removal of any point without an exact quotation.
- Live runs are compared with a known answer. A fixed rule blocks permissions presented as obligations.
- A failed agent gets a second attempt with the larger model. Each kind of test has its own field.
- History of quality, cost and time, with alerts, and an optional weekly check.

**Measurements**
- Ten repeated runs, and ten search methods on 52 questions about the AI Act.
- A 30-answer sample for an independent reviewer.

**Documentation**
- New architecture, results and installation documents. Version, results and screenshots come from one source and are checked.

## 1.09 — 31 December 2026

- Runner for OpenAI, Anthropic and Google models, with time, tokens and failures.
- Fixed version and fingerprint for every prompt.
- Blind human review, comparison of matched cases, and a study with and without assistance. The tools exist; no study with people has been run.
- First real OpenAI results: 200 answers on 100 fictional cases.
- Live AI Lab for the owner, with a spending limit.

## 1.08 — 31 December 2026

- Agent Playground, with independent checks of each agent's evidence.
- Four-agent pipeline and 100 fictional test cases.

## 1.06 — 31 December 2026

- Evaluation Lab to compare people, fixed rules and models.

## 1.05 — 31 December 2026

- Website with a guided demo and a workspace for your own text.
- The rule engine was tested on articles of the EU AI Act it had not seen. List items stay with their obligation, and exemptions are no longer read as prohibitions.
- Demo Mode uses the text that the visitor enters.

## 1.04 — 18 June 2026

- First public version: Python app, SAF-T PT example case, tests and CI.
