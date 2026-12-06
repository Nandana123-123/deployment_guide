# Track: CDR (cloud detection and response)

**Goal:** notice risky things happening in the account, shortly after they happen, and produce a finding.

## Ideas (pick a few)
- Make sure a **CloudTrail trail** delivers to a private S3 bucket (check what already exists in the account first).
- **EventBridge rule → Lambda** for a handful of events:
  - console login without MFA / root usage
  - `PutBucketPolicy` / `PutPublicAccessBlock` that makes a bucket public
  - `AuthorizeSecurityGroupIngress` to `0.0.0.0/0`
  - `CreateAccessKey`, `StopLogging`/`DeleteTrail`, `DisableKey`
- Turn each match into a **normalized finding** (use the demo's schema) and store it in S3 / DynamoDB; show it in the UI as a "detection" source.
- **Athena over CloudTrail logs** for investigation queries ("who touched this bucket this week?").
- Add an **alert** via SNS email; add a runbook line for each detection ("what do I do when this fires?").
- Safe **attack simulation**: write a small script that performs the risky actions in *your* sandbox (then reverts them), so detections have something to fire on.
- Stretch: correlate two events into one story (security group opened, then login from a new IP).

## Cheap approach
EventBridge + Lambda + SNS are near-free. Avoid enabling paid analytics services at scale; sample or filter.

## Security caveat
Your detector's role should be read-only plus write to its own bucket. Detectors that can remediate are powerful; gate any auto-remediation behind approval.

## Done looks like
A risky action in your sandbox appears as a finding within a few minutes, with who/what/when, and you can explain false positives.

## Read more
AWS CloudTrail and EventBridge docs; MITRE ATT&CK Cloud matrix; CIS AWS Foundations benchmark.
