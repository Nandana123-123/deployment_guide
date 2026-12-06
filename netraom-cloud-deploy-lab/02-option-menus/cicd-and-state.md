# Option menu 8: CI/CD and state

## Deploy workflow

| Option | Notes | Pick this if |
|---|---|---|
| **Local `make up` / `make destroy`** | Simple and transparent | Starting out |
| **GitHub Actions with OIDC** | No long-lived keys; assumes a role you create (with the boundary) | You want a real pipeline |
| **CodeBuild/CodePipeline** | AWS-native | You want to stay inside the account |

Role for CI via OIDC: trust the GitHub OIDC provider with a `sub` condition tied to your repo and branch. Be careful: the sandbox restricts who can create OIDC providers; ask your mentor if blocked.

## Free checks to run in CI or locally
`tofu fmt -check`, `tofu validate`, `tflint`, `checkov` or `trivy config`, unit tests for your code, `sam validate`/`cfn-lint` if you use them.

## IaC state

| Option | Notes | Pick this if |
|---|---|---|
| **Local state** | Simplest; lives on your laptop | Solo PoC. Back it up or accept re-importing |
| **S3 backend (+ lockfile)** | Shared, durable; bucket must be private and versioned | Two people deploy, or you want to practice |
| **CloudFormation/SAM** | AWS keeps state | You want none to manage |

State can hold secrets. Do not commit it. If you use S3, encrypt it and block public access.

## Traps
- Losing local state means orphaned resources; tag everything so you can find them.
- Two people applying the same state at once corrupts it; use locking.
