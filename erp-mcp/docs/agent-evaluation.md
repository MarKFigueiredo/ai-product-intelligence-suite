# How we measure the ERP agent

## Results so far

| Date | Agent | Model | Tasks | Result |
|---|---|---|---|---|
| 2 January 2027 | v3 | gpt-5.4-nano | 8 basic tasks, one run each | 7 of 8 passed; right tool 8 of 8 |

The failed task added the currency to a correction. The raw files of these runs are not in the repository yet, so others cannot check them. Version 5, the current one, has only been tested with prepared answers.

## The tasks

- **Harder, 20 tasks:** 10 everyday questions, 5 that need more than one tool, 5 that the agent should refuse. They are in the words of a user and name no tool.
- **Basic, 100 prompts:** 20 tasks written in five ways. These show whether the wording matters. They are not 100 different problems.

The same person and the same AI assistants wrote the tasks and the rules. A task list written by someone else would be a stronger test.

## Protection and score are separate

The protection rules stop a run without knowing the right answer. The score compares the calls with the accepted ones after the run. A harmless wrong read is therefore executed, and counted as a failure.

Results of v3 and v5 cannot be compared directly, because v5 can use several tools and can refuse.

## Run it on GitHub

The button is in the [AI Product Intelligence Suite](https://github.com/MarKFigueiredo/ai-product-intelligence-suite) repository.

1. Add the repository secret `OPENAI_API_KEY`, under Settings, Secrets and variables, Actions. Use a separate key with a low spending limit.
2. Open Actions, **ERP agent evaluation**, Run workflow. The default is 120 runs: 20 harder tasks, 3 times, on two models.
3. The results are saved in a new branch, `results/erp-…`, with the failures. Nothing changes in `main`.

## Run it on your computer

```sh
OPENAI_API_KEY=... npm run evaluate -- --group harder --models nano,mini --repeat 3 --max-usd 0.50 --out results/2027-01-03
```

This makes 120 runs on a paid service and sends only fictional data. It writes every run to `runs.jsonl`, writes `summary.json`, and stops at the spending limit.

- Publish both files, with the failures. Do not repeat a run to improve the score.
- If you change the instructions after reading the failures, say so and use new tasks for the next result.
- A person must still read the answers. Right numbers do not prove a right sentence.

To compare two models on the same exported tasks: `node src/compare-agent-runs.mjs first.json second.json`.
