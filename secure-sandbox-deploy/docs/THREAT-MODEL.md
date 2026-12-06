# Threat model — CSPM cloud demo

## What we protect

Synthetic CSPM findings (not customer data), Cognito credentials, the ASM sandbox bill, and the AWS account guardrails.

## Entry points

| Entry point | Who can reach it | Authentication | Notes |
|---|---|---|---|
| CloudFront UI | Internet (geo may limit to IN) | Cognito login for app use | HTML login page is public |
| CloudFront `/api/*` | Internet | JWT (Cognito) + origin secret | Data routes 401 without JWT |
| API Gateway URL | Internet | JWT; Lambda still requires `X-Origin-Verify` | Direct URL should not return data |
| S3 UI / data buckets | AWS principals only | IAM + OAC | Not public |
| Cognito | Internet (auth API) | Username/password | Password policy + optional MFA |
| OpenTofu apply | SandboxDeveloper SSO | SSO session | Human deploy path |

## STRIDE-lite

- **Spoofing:** JWT authorizer + Cognito; origin secret stops using the raw API URL even with a stolen token from a non-CloudFront client unless they also have the secret (not in the browser).
- **Tampering:** Snapshots in S3 with SSE; TLS-only bucket policy; UI private + OAC.
- **Repudiation:** CloudWatch access logs and Lambda logs include `sub`; CloudTrail for AWS API.
- **Information disclosure:** Unauthenticated `/api/assets` → 401; no customer data; logs must not dump tokens.
- **DoS / cost:** API throttle 25/50; optional Lambda reserved concurrency; monthly budget email.
- **Elevation:** **Viewer vs admin** Cognito groups. Only `admin` may `POST /api/admin/active-fixture`. Viewers still read inventory/findings. Lambda role cannot create IAM (permissions boundary).

## Top 3 risks

1. **Stolen demo password** — rotate `demo_user_password`; optional MFA; short JWT (1h).
2. **Viewer becoming admin** — empty Cognito groups currently treated as admin (legacy demo user). Always assign `viewer` or `admin` after creating a user.
3. **Runaway bill** — WAF/GuardDuty off by default; destroy after demo; budget alarm.
