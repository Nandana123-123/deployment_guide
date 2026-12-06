# The brief

> Guidance. These are example outcomes, not exit criteria. We describe **what**, never **how**.

## The idea

Today the demo (`netraom-cspm-graph-demo`) runs on your laptop with Docker. Take it to the cloud:
a browser can reach it, it holds synthetic CSPM data (assets, findings, toxic combinations), you can
operate and debug it, it is reasonably secure, and it costs very little.

## A good result might look like

1. **It runs in your sandbox.** You can open a URL and see inventory, findings and at least one toxic-combination path from the `enterprise` fixture.
2. **It is private by default.** An unauthenticated request does not get data.
3. **One command up, one command down.** After destroy, nothing billable remains (check with the tag search).
4. **You can explain the bill.** A cost estimate beside the actual spend.
5. **You can debug it.** A short runbook answers: deploy fails, API returns 500, UI shows no data.
6. **You made choices on purpose.** Your design note says what you picked, what you rejected, and why.

## Things the demo gives you

- Fixtures: `fixtures/raw` (cloud-API-shaped) and `fixtures/normalized` (graph/finding shape).
- A rule engine and graph patterns (T1-T9) in `vendor/netraom-graph-writer`.
- Schemas in `vendor/netraom-contracts`.
- A UI, and an API with Swagger.

Your freedom: how it is hosted, stored, secured, deployed and observed.

## Suggested slices (build the smallest thing first)

| Slice | Idea | Why start here |
|---|---|---|
| 0 | Hello world: one bucket + destroy | Learn the loop and the sandbox guardrails |
| 1 | Static UI reachable in the cloud | First visible win, cheap |
| 2 | API in the cloud serving fixture data | Introduces compute, IAM, logs |
| 3 | Graph/rules evaluated in the cloud | The interesting part |
| 4 | Ingest real sandbox inventory (your own small scanner) | Optional stretch: boto3 / gcloud to normalized JSON |
| 5 | Monitoring, patching story, extension track | Operate like an owner |

## Suggested pace (adjust freely)

| Week | Focus |
|---|---|
| 0 | Access, hello-world, read the demo |
| 1 | Pick options, write design note, cost worksheet |
| 2 | Slices 1 and 2 |
| 3 | Slice 3, monitoring, runbook |
| 4 | Drills, one extension track, teardown, reflection |

Optionally ask a mentor to look at your design note **before** the first apply. It is cheap and useful.

## What we are not telling you

The architecture. Part of the learning is arriving at one and defending it. See the
[option menus](../02-option-menus/README.md) for the trade-offs.
