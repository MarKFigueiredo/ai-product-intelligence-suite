# AI Product Intelligence Suite

[![CI](https://github.com/MarKFigueiredo/ai-product-intelligence-suite/actions/workflows/ci.yml/badge.svg)](https://github.com/MarKFigueiredo/ai-product-intelligence-suite/actions/workflows/ci.yml)
![Coverage](.github/badges/coverage.svg)
![Version](https://img.shields.io/badge/version-1.13-blue)

**Turn a regulation into tested requirements, and keep the sentence each one came from.**

[Website](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/) · [Python app](https://ai-app-intelligence-suite.streamlit.app/) · [Results with real AI models](docs/AI_RESULTS.md) · [Documentation](docs/README.md)

![Home page: a pasted rule becomes obligations and tests](assets/screenshots/01_home.png)

Paste a rule in English or Portuguese. The suite separates what you must do from what is only advised or allowed, suggests how to test it, and keeps the exact source sentence. A person accepts or rejects every suggestion.

This project is a portfolio case study, not a commercial product. It does not give legal, tax or regulatory advice.

## Does the AI work?

Measured with OpenAI models on 1 January 2027. [All results and failures](docs/AI_RESULTS.md)

| Question | Result |
|---|---|
| Does a run with four agents give a correct result every time? | 8 of 10 runs passed every check |
| Does search understand everyday questions about the EU AI Act? | 37 of 40 found the right article; keyword search found 19 |
| Do the fixed rules work on a law they had not seen? | 100% of the obligations found in English, 74% in Portuguese |

In one early run, a model turned an optional step into an obligation and the product reported success. That failure led to the checks in this version. [See the recorded run](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/live-runs/)

Limits: the cases are fictional, an AI assistant wrote the expected answers, and no second person has reviewed them yet.

## How it works

```mermaid
flowchart LR
    A[Regulation] --> B[1 · Interpret<br>obligations with<br>their sentence]
    B --> C{A person<br>accepts?}
    C -- no --> X[Rejected,<br>with the reason]
    C -- yes --> D[2 · Define and test<br>requirement, positive<br>and negative test]
    D --> E[3 · Check the message<br>no promises the<br>product cannot keep]
    E --> F[4 · Investigate<br>problems]
    F --> G[Decision record]
```

If the source changes, everything that depends on it needs a new review.

| | |
|---|---|
| ![Obligations proposed by a scripted model, with the source beside them](assets/screenshots/02_interpret.png) | ![A project started from the visitor's own text](assets/screenshots/03_own_project.png) |
| The source stays beside every proposal | Your own text becomes a project |
| ![Real AI runs compared with the known answer](assets/screenshots/04_real_runs.png) | ![The Python app](assets/screenshots/05_python_app.png) |
| Real runs, including the one that failed | The Python app, with file upload |

## What is real and what is simulated

| Part | Status |
|---|---|
| Rules that read your text, in the website and the Python app | Real, no AI model |
| Four-agent runs and questions about the EU AI Act, in the Live AI Lab | Real OpenAI models; only the owner can start a run |
| ERP tools and invoice checks | Real code on fictional data; not connected to an ERP |
| Recorded runs, benchmark and search comparison | Real measurements |
| Model proposals in the guided demo | Written in advance, to show a mistake |
| Roles in the Python app | Simulated |
| Jira, GitHub and Slack | Files ready to send; live sending needs your own credentials |
| Company accounts, encrypted storage, fixed audit records | Not built |

More detail: [system overview](docs/SYSTEM_OVERVIEW.md) and [what has not been proven](VALIDATION_LIMITATIONS.md).

## ERP Intelligence MCP

[Follow a rejected invoice](https://marco-ai-intelligence-workspace.sprystarling64.chatgpt.site/product/mcp/) from the cause to a person's decision. Its tools let an AI agent read fictional ERP data, explain a problem and preview a fix. No tool can approve or write. In a first test with a real model, 7 of 8 fixed tasks passed, one run each. The current version has stricter rules and has not been measured yet.

[Requirements](docs/ERP_MCP_PRD.md) · [User test guide](docs/ERP_USER_TEST.md) · [Code and installation](erp-mcp/README.md)

## Run it

```bash
git clone https://github.com/MarKFigueiredo/ai-product-intelligence-suite.git
cd ai-product-intelligence-suite
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Demo Mode is on by default and needs no key. [Installation guide](docs/INSTALL.md)

## Runtime and reproducibility

Tested with Python 3.12 and Node.js 22. `requirements.txt` limits each dependency to compatible versions. CI runs the tests, and it also fails if the results, the version or the published files do not match the repository.

## What this case study shows

1. domain understanding: Portuguese invoicing (SAF-T PT), with the [EU AI Act](docs/AI_RESULTS.md) and [Swiss QR-bill](docs/SWISS_QR_BILL_SECOND_DOMAIN_CASE.md) as further tests;
2. AI workflow design;
3. human-in-the-loop review;
4. risk-aware communication;
5. evaluation discipline;
6. enterprise readiness judgment;
7. product strategy.

[Review guide](PORTFOLIO_REVIEW_GUIDE.md) · [Product strategy](PRODUCT_STRATEGY.md) · [Example case](HERO_CASE_STUDY.md) · [Changelog](CHANGELOG.md)

Legal text: Regulation (EU) 2024/1689, © European Union, EUR-Lex.
