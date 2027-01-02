# Validation and limitations

This is a portfolio prototype, not a compliance product. Results are in [docs/AI_RESULTS.md](docs/AI_RESULTS.md).

## Checked by code

- A quotation exists, word for word, in the source.
- IDs and quotations do not change between agents.
- A sentence that only allows something does not become an obligation.
- Each requirement has a pass/fail criterion, and each one has a positive and a negative test.
- Risky promises are found by wording.
- When a source changes, earlier decisions have to be reviewed again.

## Measured with real models

- Ten repeated runs of one fictional example.
- Two OpenAI models on 100 fictional cases, one answer each.
- Ten search methods on 52 questions about the EU AI Act.

## Not proven

| Gap | What would close it |
|---|---|
| Whether the answers are right in meaning | A second person reviews the 30-answer sample, then the rest |
| Whether it saves time | The study with and without assistance, with real participants |
| How other providers compare | Runs with Anthropic and Google models; the code is ready |
| Whether it works on customer documents | A pilot with real documents and agreed rules for the data |
| Whether the newest fixes work | The ten runs again, with version 1.10 or later |
| Whether a real model uses the ERP tools well | More than the first eight runs: requirement R10 of the [ERP MCP](docs/ERP_MCP_PRD.md) |
| Whether finance people find the ERP MCP useful | Three to five sessions with the [test guide](docs/ERP_USER_TEST.md) |
| Whether the ERP connectors work | One read from a real test environment for each ERP |
| Whether the search answers are right | Real questions in the Live AI Lab, checked by a person |

An AI assistant wrote the test cases, the questions and most expected answers. No lawyer has checked them.

## Always a human decision

- What a rule means, and whether it applies
- Whether a requirement is accepted
- What customers are told
- Any use with private or confidential data

## Known limits

- The rules look for words such as *must*, *shall* or *deve*. They miss obligations written in other ways. Portuguese law often uses the plain present tense, so more is missed there.
- An exact quotation does not prove that the conclusion is right.
- There are no company accounts, encrypted storage or audit records that cannot be changed. Roles in the Python app are simulated.
- The published websites are public. Do not use confidential text.
