# Debug

A suggested order when something fails. Write your findings in your debug log ([template](../06-templates/runbook.md)).

## 1. Is it the deploy, the permission, the network, or the code?

| Symptom | Look at |
|---|---|
| Deploy fails | Full error text; CloudFormation **Events** tab; `tofu plan` diff; provider/region/profile |
| `AccessDenied` | Which principal? which action? which resource? Is it an **SCP**, a **permissions boundary**, or a missing allow? (see below) |
| Timeout / no response | Lambda timeout, security groups, subnet routes, NAT/VPC endpoint, DNS |
| 5xx from API | CloudWatch Logs for the function (`aws logs tail /aws/lambda/<name> --follow`), X-Ray traces |
| UI is blank | Browser dev tools: Network tab (CORS? 403? wrong URL?), Console, CDN cache |
| Data missing | Trace the run id: raw → normalized → graph → API; check object keys in S3 |
| Unexpected bill | Cost Explorer by service/tag; look for NAT, logs, idle compute, data transfer |

## 2. Tools worth knowing
- **CloudWatch Logs / Logs Insights**: `fields @timestamp, @message | filter @message like /ERROR/ | sort @timestamp desc`
- **CloudTrail event history**: who called what, and the exact error code. Great for denials.
- **IAM Policy Simulator** and `aws iam simulate-principal-policy`.
- **`aws sts decode-authorization-message`** to read encoded denial messages.
- **X-Ray** for request paths; **VPC Reachability Analyzer** (costs a little) for network.
- **`sam logs`, `sam local invoke`**, `tofu console`, `tofu state list`, `tofu show`.
- GCP: Logs Explorer, Cloud Audit Logs, Policy Troubleshooter.

## 3. Reading AccessDenied
- "explicit deny in a **service control policy**" → org guardrail; you cannot change it. Redesign.
- "explicit deny in a **permissions boundary**" → the role you are using is bounded; the boundary does not allow it.
- "**no identity-based policy** allows" → missing allow on your role; add the narrowest permission.
- "**resource-based policy**" (bucket/key/queue) → check the policy on the resource, not the role.
- KMS: both the key policy and the role may need to allow it.

## 4. Habit
Change **one thing** at a time. Keep a log: symptom → hypothesis → test → result. This is the part reviewers (and your future self) value most.

Practice with the [drills](../05-drills/README.md).
