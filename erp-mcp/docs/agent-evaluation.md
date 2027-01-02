# ERP model evaluation protocol — corpus v1

The owner-only web runner exposes 100 fixed prompts: 20 base scenarios × five formulations. The four non-baseline variants cover plain language, business context, Portuguese, and scope disambiguation. Ground-truth tool and arguments are locked across each family. This measures prompt robustness, not 100 independent ERP datasets.

The historical v3 baseline (2 January 2027, Nano) was 7/8 completed, 8/8 correct tools and 3/3 exact structured citation tasks. It is not a v4 evaluation.

## Paired real-model experiment

Use the **same task ID and agent version** on Nano and Mini. Export each JSON trace. Respect the shared eight/day and sixty/month limits. Do not retry failed tasks merely to improve the score. Begin with the historical eight tasks, then rotate the variant groups. The full 100×2 experiment requires 200 runs and cannot finish within one monthly quota. Do not relax quotas to finish it.

Run the offline comparison without any API key:

```sh
node src/compare-agent-runs.mjs nano-invoice.json mini-invoice.json
```

The comparator excludes unpaired tasks, refuses ambiguous duplicate exports, compares pass rate, cost and latency, and reports paired disagreement. Cost remains unknown when usage is unavailable. Each complete or blocked run needs independent semantic review; exact structured citations do not establish that all prose is supported. Preserve raw exports separately; never publish authentic ERP data.

No paid benchmark runs are included in this catalogue release. Mocked routing tests are not model efficacy results.
