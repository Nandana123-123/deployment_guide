# Fixed limits (not guidance)

Everything else in this repo is optional direction. These are facts about your environment.

## 1. Sandbox guardrails are enforced by the platform

You have the **SandboxDeveloper** role in a pool account. It is broad (build almost anything) but bounded.
You cannot grant yourself more power. You do not need to, and trying to is out of bounds.

### Creating IAM roles (Lambda execution roles, task roles, ...)

You **can** create roles, if all of these hold:

| Rule | In practice |
|---|---|
| Role carries the **sandbox permissions boundary** | `iam:PermissionsBoundary = arn:aws:iam::<your-account-id>:policy/netraom/netraom-sandbox-boundary` |
| Role has an **`owner` tag** | `tags = { owner = "<your-name>" }` |
| You pass the role only to allowed services | Lambda, ECS tasks, Step Functions, EventBridge, Scheduler, API Gateway, CloudFormation, CodeBuild, EC2 |
| You do not touch protected platform roles | e.g. `OrganizationAccountAccessRole`, `netraom-lease-runner`, StackSet/SSO roles |

You **cannot**: remove or swap a role's boundary, edit the boundary policy, or create IAM users/org/account-level
changes. The boundary also means **a role you create can never create more roles or become admin**, so your
app code cannot do IAM writes either (design around that).

The tofu module `aws-lambda-workload` already requires a permissions boundary input, so pass the boundary ARN above.

### Reading a denial

`AccessDenied` messages may say `explicit deny in a service control policy` (organization guardrail) or
`no identity-based policy allows` (your role lacks it) or `explicit deny in a permissions boundary`
(the role you are using is bounded). Which one tells you where to look. See [debug lead](../03-leads/debug.md).

## 2. Data

Synthetic data only. No real customer data, no real credentials, no production exports.

## 3. Scope

Work only in your sandbox account / project. Do not run anything against Scanner, Portal, or any non-sandbox account.

## 4. Regions

Use the regions your account allows (the guardrails may block others). Prefer one region to keep things simple and cheap.

## If you think a limit is wrong

Ask your mentor. Do not work around it.
