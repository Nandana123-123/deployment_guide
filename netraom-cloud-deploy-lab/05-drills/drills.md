# Drills

Format: **Setup** (create the fault) · **Symptom** · **Hints** (open one at a time) · **You should learn**.

## 1. Denied by the boundary
**Setup:** create a Lambda role (with the sandbox boundary and `owner` tag) and give it an inline policy allowing `iam:CreateRole`. Invoke code that calls it.
**Symptom:** `AccessDenied` even though the inline policy allows it.
**Hints:** (1) Read the exact denial text. (2) What is a permissions boundary and which policies does it intersect with? (3) Compare effective permissions with the Policy Simulator.
**Learn:** boundary ∩ identity policy = effective permissions; why app code cannot do IAM writes in the sandbox.

## 2. The timeout
**Setup:** a Lambda that loads the `enterprise` fixture with default 3s timeout and 128 MB.
**Symptom:** `Task timed out` intermittently.
**Hints:** (1) Look at `REPORT` lines (Duration, Max Memory Used). (2) Is it CPU/memory bound? (3) Cold start vs handler time.
**Learn:** memory ↔ CPU, timeouts, cold starts; cost of right-sizing.

## 3. Empty UI
**Setup:** deploy the UI and API but leave a wrong API URL or missing CORS header.
**Symptom:** UI loads, no data.
**Hints:** (1) Browser Network tab. (2) Status codes and response headers. (3) CDN cache and config file.
**Learn:** tracing browser → CDN → API → data.

## 4. Destroy hangs
**Setup:** put objects in a bucket, then `destroy`; or put a Lambda in a VPC.
**Symptom:** destroy errors on `BucketNotEmpty` or waits on an ENI.
**Hints:** (1) Read what resource is blocking. (2) Empty/force-destroy vs lifecycle. (3) Order of deletion.
**Learn:** dependency order and clean teardown.

## 5. The surprise bill
**Setup:** (thought experiment or tiny real one) leave a NAT Gateway or an every-minute schedule on for an hour.
**Symptom:** Cost Explorer shows an unexpected line.
**Hints:** (1) Group by service, then usage type. (2) Filter by your `owner` tag. (3) Which resource has an hourly price?
**Learn:** cost forensics, tags, and why idle matters.

## 6. The open bucket
**Setup:** make a sandbox bucket public by policy (if the guardrails permit; otherwise review a sample policy).
**Symptom:** Access Analyzer / your scanner flags it.
**Hints:** (1) What does Block Public Access do? (2) Fix in IaC, not the console. (3) Prove it: unauthenticated `curl` returns 403.
**Learn:** detect, fix, and *prove* closure.

## 7. Drift
**Setup:** change a tag or setting in the console on a resource managed by IaC.
**Symptom:** the next `plan` shows a diff you did not write.
**Hints:** (1) Read the plan. (2) Revert, import, or accept? (3) How do you stop it happening (who owns the resource)?
**Learn:** drift and single ownership.

## 8. Vulnerable dependency
**Setup:** pin an old version of a library with a known CVE in your function.
**Symptom:** `pip-audit` / `trivy fs` flags it.
**Hints:** (1) Find the fixed version. (2) Update, rebuild, test on fixtures. (3) Redeploy and verify; know the rollback.
**Learn:** a patch cycle end to end.

## 9. Stuck stack
**Setup:** create a CloudFormation/SAM stack with a resource that fails (invalid property) during update.
**Symptom:** `UPDATE_ROLLBACK_FAILED` or `ROLLBACK_COMPLETE`.
**Hints:** (1) Events tab, find the first failure. (2) Continue update rollback (skip resources) vs delete the stack. (3) Fix the template and redeploy.
**Learn:** CloudFormation state machine and recovery.

## 10. Wrong external ID
**Setup:** a role that trusts a principal with an external ID condition; assume it with a wrong ID.
**Symptom:** `AccessDenied` on `AssumeRole`.
**Hints:** (1) Which condition failed? CloudTrail shows the call. (2) Compare trust policy and request. (3) Why external IDs exist (confused deputy).
**Learn:** cross-account trust and the confused-deputy problem.
