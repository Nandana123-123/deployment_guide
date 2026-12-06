# netraom-cloud-deploy-lab

A reference repo for interns: take the **local CSPM demo** and run it in a **sandbox cloud account**,
while getting comfortable with cloud foundations, deployment, debugging, security and cost.

> **This is guidance, not a rulebook.** Everything here is a lead to help you choose a direction.
> Pick what fits, skip what doesn't, and tell your mentor why when you deviate.
> The only hard limits are the sandbox guardrails already enforced on your account
> (see [Fixed limits](00-start-here/fixed-limits.md)).

We deliberately do **not** hand you an architecture. You design it, you can defend it, and you can
tear it down again.

## What you are working with

| You have | What it is |
|---|---|
| [`netraom-cspm-graph-demo`](https://github.com/netraom/netraom-cspm-graph-demo) | The app that runs locally today (Docker: API, Postgres, Neo4j, UI) with synthetic fixtures |
| [`netraom-tofu-modules`](https://github.com/netraom/netraom-tofu-modules) | Hardened OpenTofu modules (S3, Lambda, DynamoDB, messaging, static site, ...) you may reuse |
| The academy repos | Background reading on cloud, IaC, CSPM concepts |
| A sandbox account | AWS and/or GCP pool account with the SandboxDeveloper role |

You do **not** need (and do not have) access to production repos. Everything here works with the above.

## How to use this repo

1. Read [00-start-here](00-start-here/README.md) (15 minutes).
2. Read the [brief](01-brief/README.md): the outcome we hope for, not how to build it.
3. Browse the [option menus](02-option-menus/README.md) and choose a direction. Write a short design note
   using [06-templates/design-note.md](06-templates/design-note.md).
4. Build in small slices. Use the [lifecycle leads](03-leads/README.md) when you get stuck or curious.
5. Try the optional [practice drills](05-drills/README.md) and [extension tracks](04-extension-tracks/README.md).
6. Tear everything down, and write a short [reflection](07-reflect/README.md).

## Map

```
00-start-here/        access, fixed limits, good habits, keeping costs low
01-brief/             what a good outcome looks like (no architecture)
02-option-menus/      one page per decision: options, cost, security, effort
03-leads/             develop, deploy, run, debug, patch, monitor, secure, maintain
04-extension-tracks/  optional: CDR, CIEM, data security, GCP mirror
05-drills/            optional break-and-fix practice
06-templates/         design note, cost worksheet, threat model, runbook, teardown, tiny starters
07-reflect/           reflection prompts
references/           where to read more (public docs and the repos you can see)
```

## Principles

- **Cheap and correct beats fast.** This is a demo / PoC. Optimize through design (right sizing, TTLs,
  lifecycle rules), not by paying for performance.
- **Secure by default.** Private by default, least privilege, no long-lived keys, synthetic data only.
- **Everything is destroyable.** If you cannot tear it down in one command, that is the first thing to fix.
- **Write down what broke.** Debugging notes are the most valuable thing you will produce.
