# Runbook — CSPM cloud demo (ASM)

## Operations

- **Deploy (full):** from `secure-sandbox-deploy`, after SSO and `terraform.tfvars`: `.\deploy.ps1 -Action up`
- **Snapshots only:** `.\deploy.ps1 -Action data-only` (uploads `aws` + `enterprise` JSON to S3)
- **Destroy:** `.\deploy.ps1 -Action down` then `.\deploy.ps1 -Action verify-tags`
- **Logs:** CloudWatch `/aws/lambda/cspm-nand01-api` and `/aws/apigateway/cspm-nand01`
- **How to tell it worked:** sign in → Dashboard shows asset/finding counts; `.\security-tests\smoke.ps1` prints PASS

## URLs

| Item | Value |
|------|--------|
| Site | https://d1ou7w43mro6xp.cloudfront.net/ |
| Admin demo user | `demo@nandana.sandbox` |
| Viewer example | `mihika@mihika.sandbox` (after group assign) |

## Common failures

| Symptom | Likely cause | How to check | Fix |
|---|---|---|---|
| Deploy fails on snapshot | Missing Python packages | `python -c "import networkx"` | `pip install networkx pydantic sqlalchemy` |
| Deploy fails IAM | Wrong account / expired SSO | `aws sts get-caller-identity` | `aws sso login --profile sandbox-asm` |
| API 401 after login | Token expired or not sent | DevTools → `/api/assets` headers | Sign out and in; JWT is 1 hour |
| API 403 with JWT | Missing CloudFront origin header, or viewer hitting admin route | Direct API GW URL vs CloudFront; `/api/me` role | Use the CloudFront URL; admin group for fixture switch |
| UI shows no data | Snapshot missing in S3 or wrong fixture | `aws s3 ls s3://cspm-nand01-data/api/snapshots/` | `.\deploy.ps1 -Action data-only` |
| Viewer can switch fixtures | User not in `viewer` group (empty groups = admin fallback) | `GET /api/me` | `.\scripts\assign-cognito-group.ps1 -Username … -Group viewer` then **new login** |
| Stale UI | CloudFront cache | Hard refresh | `aws cloudfront create-invalidation` via deploy script |
| AccessDenied CreateRole | Missing boundary or `owner` tag | IAM error text | Pass `permissions_boundary_arn` and owner in tfvars |

## Debug log

| Date | Symptom | Hypothesis | Test | Result / fix |
|---|---|---|---|---|
| 2026-12-06 | `sandbox-portal` missing | Profile is ASM | `aws configure list-profiles` | Use `sandbox-asm` |
| 2026-12-06 | Snapshot `networkx` missing | Local Python env | pip install | Snapshot generator runs |
