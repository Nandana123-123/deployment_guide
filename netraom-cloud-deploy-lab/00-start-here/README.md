# Start here

> Guidance, not a rulebook. Only [fixed limits](fixed-limits.md) are enforced.

## 15-minute checklist (suggested)

- [ ] Sign in to your sandbox account with SSO (AWS: `aws sso login`; GCP: `gcloud auth login`).
- [ ] Confirm who you are: `aws sts get-caller-identity` / `gcloud auth list`. The role name should contain `SandboxDeveloper`.
- [ ] Read [fixed-limits.md](fixed-limits.md) so an `AccessDenied` does not surprise you.
- [ ] Skim [good-habits.md](good-habits.md) and [keeping-costs-low.md](keeping-costs-low.md).
- [ ] Run the demo locally once (`netraom-cspm-graph-demo/docs/student-guide.md`) so you know what "working" looks like.
- [ ] Set a billing alarm / budget if your account does not already have one ([cost worksheet](../06-templates/cost-worksheet.md)).
- [ ] Do a **hello-world deploy and destroy** (a bucket with the tofu module is enough) before anything bigger.

## Tools to install

| Tool | Why | Notes |
|---|---|---|
| OpenTofu (or Terraform) | IaC | The tofu modules target OpenTofu >= 1.10 |
| AWS CLI v2 / gcloud | Poke at the account | Use SSO profiles, not access keys |
| SAM CLI | Serverless build and local invoke | Optional, only if you pick SAM |
| Docker | Run the demo, build images | |
| `jq`, `curl` | Debugging APIs | |
| `tflint`, `checkov` or `trivy` | Free local security/lint checks | Optional, see [good habits](good-habits.md) |

## Using the tofu modules without private access

Modules are plain directories. Easiest path: clone `netraom-tofu-modules` next to your work and use a
**relative path source**:

```hcl
module "ctx" {
  source  = "../netraom-tofu-modules/modules/netraom-context"
  service = "<ask your mentor for the service name to use>"
  # ...see the module README for the other inputs
}
```

`netraom-context` only accepts service names from its built-in registry. If `tofu plan` complains about
`service`, ask your mentor which registered name to use. That is expected, not a bug in your code.

Roles you create must carry the sandbox boundary; see [fixed-limits](fixed-limits.md).

## Getting unstuck

1. Read the error message fully (the denying policy is often named in it).
2. Check [03-leads/debug.md](../03-leads/debug.md).
3. Write down what you tried (it becomes part of your reflection).
4. Ask your mentor.
