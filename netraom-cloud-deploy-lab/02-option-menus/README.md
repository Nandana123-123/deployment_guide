# Option menus

> Guidance. Each page lists options, rough cost shape, security notes, effort, "pick this if", and a trap to know about.
> Mix and match. Write your choice and reason in your [design note](../06-templates/design-note.md).

| # | Decision | Page |
|---|---|---|
| 1 | IaC tool: OpenTofu, Terraform, CloudFormation, SAM, CDK | [iac-tool.md](iac-tool.md) |
| 2 | Compute | [compute.md](compute.md) |
| 3 | Data: relational, graph, files | [data-and-graph.md](data-and-graph.md) |
| 4 | API and auth | [api-and-auth.md](api-and-auth.md) |
| 5 | UI hosting | [ui-hosting.md](ui-hosting.md) |
| 6 | Async, scheduling, scanning | [async-and-scheduling.md](async-and-scheduling.md) |
| 7 | Secrets and config | [secrets-and-config.md](secrets-and-config.md) |
| 8 | CI/CD and state | [cicd-and-state.md](cicd-and-state.md) |
| 9 | GCP equivalents | [gcp-equivalents.md](gcp-equivalents.md) |

A fair question for every choice: **what does it cost when idle, what does it expose, and how do I debug it at 11pm?**
