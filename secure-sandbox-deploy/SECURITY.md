# Security control mapping

| Playbook item | Implementation |
|---------------|----------------|
| Login on the app | Cognito User Pool + UI `LoginGate` (no data without session) |
| JWT on API | API Gateway HTTP API JWT authorizer (Cognito) |
| `test-auth` | `deploy.ps1 -Action test-auth` hits `/api/assets` without `Authorization` |
| `test-all` | `deploy.ps1 -Action test-all` — auth + bypass + scans + `security_features` output |
| API bypass blocked | CloudFront injects `X-Origin-Verify`; Lambda rejects missing/wrong secret (`403`). `deploy.ps1 -Action test-api-bypass` |
| Per-Lambda IAM | `api` role: `s3:GetObject`/`ListBucket` on `api/*` + `PutObject` on `active_fixture.json` + logs |
| Lambda concurrency cap | Optional `lambda_reserved_concurrency` (default 0; sandbox quotas are tight) |
| Boundary + `owner` tag | `permissions_boundary_arn` on Lambda role; default_tags on provider |
| No static keys | SSO only; `scripts/scan_secrets.py` fails on `AKIA` patterns |
| S3 hardened | BPA, SSE-S3, versioning, TLS-only, ownership enforced, deny unencrypted `PutObject` on data, lifecycle on old versions |
| S3 access logging | Optional `enable_s3_access_logging` → dedicated log bucket, 14-day expiry |
| Secrets in tfvars | Demo password in tfvars for PoC — rotate; origin verify secret is random, not in outputs |
| Synthetic data | Snapshot from public demo fixtures only |
| No public IPs | Serverless only |
| Security headers | CloudFront: CSP, HSTS, XSS, Permissions-Policy, frame deny |
| API response headers | Lambda: `no-store`, `X-Frame-Options`, `nosniff` |
| API throttling | API Gateway stage rate/burst limits |
| Cognito hardening | Strong passwords, optional TOTP MFA, token revocation, 7-day refresh |
| Geo restriction | `geo_country_codes` on CloudFront (e.g. `["IN"]`) |
| WAF | `enable_waf` — rate limit + optional `AWSManagedRulesCommonRuleSet` |
| GuardDuty | Optional `enable_guardduty` |
| Alarms + email | SNS to `alarm_email` / `budget_email` on 5xx, Lambda errors, WAF blocks |
| Scans | `deploy.ps1 -Action security` |
| Logs | CloudWatch 14-day; API GW access logs |
| Tags + teardown | `owner`, `expires`, `purpose`; `force_destroy` on PoC buckets |
| Budget | AWS budget at 50% / 80% of monthly limit |