# What this project demonstrates

Product teams in regulated software lose the link between a rule, the requirement, the test and what customers are told. This project keeps that link, with AI as an assistant and a person responsible for each decision.

| Skill | Where to see it |
|---|---|
| Knowing the domain | [Invoice-export case for Portugal](docs/HERO_SAF_T_EINVOICING_CASE.md) |
| Designing an AI workflow | [Architecture](docs/ARCHITECTURE.md): four agents, fixed checks between them, one bounded retry |
| Measuring quality | [Results](docs/AI_RESULTS.md): repeated runs, real law, a frozen set of questions |
| Learning from a failure | A wrong run was published, explained and turned into a check |
| Deciding against a feature | Two embeddings models were tested and not adopted, because they were not better |
| Keeping people in control | Each suggestion needs a decision and a reason |
| Controlling cost and access | Limits reserved before each call, one authorised account |
| Product strategy | [Users, first market, metrics and roadmap](PRODUCT_STRATEGY.md) |

It does not show results with customers, time saved or production use. See [what has not been proven](VALIDATION_LIMITATIONS.md).
