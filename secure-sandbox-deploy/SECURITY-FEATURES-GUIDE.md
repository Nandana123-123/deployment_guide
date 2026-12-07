# Security features — how they work and how to verify

This document describes every major security control on the **cloud CSPM demo site** (Cognito + CloudFront + API Gateway + Lambda + S3), explains the request path for each, and tells you how to prove it is working.

Run commands from the **`secure-sandbox-deploy`** folder (not from `infra/`).

---

## Before you verify

1. **AWS access** (same account where the site is deployed):

   ```powershell
   aws sso login --profile sandbox-asm
   $env:AWS_PROFILE = "sandbox-asm"
   ```

2. **Infrastructure must exist** — if you tore down the stack, run `.\deploy.ps1 -Action up` first.

3. **Outputs** — list URLs and flags:

   ```powershell
   .\deploy.ps1 -Action outputs
   tofu output security_features
   ```

Some checks depend on `terraform.tfvars` (for example `enable_waf`, `geo_country_codes`). If a feature is disabled in tfvars, the “how to verify” step may not apply until you turn it on and redeploy.

---

## Run all automated checks at once

```powershell
.\deploy.ps1 -Action test-all
```

This runs:

| Step | What it proves |
|------|----------------|
| `test-auth` | API does not serve data without a JWT |
| `test-api-bypass` | Hitting API Gateway directly is not a usable shortcut |
| `security` | OpenTofu format/validate, optional Checkov/tflint, local secret scan |
| `security_features` | Prints which optional controls are enabled in your deployment |

For judges or lab evidence, capture the terminal output plus a screenshot of the login page and Dashboard after sign-in.

---

## Feature reference

### 1. Login required on the website (UI gate)

| | |
|--|--|
| **What it does** | Users must sign in before the React app loads (dashboard, trust graph, inventory, findings, security posture, and all other routes). |
| **How it works** | `ui-overlay` wraps the app in `LoginGate`. Sign-in uses Cognito **USER_PASSWORD_AUTH**; tokens are stored in the browser session. The API is only called after login when `auth.ts` attaches the Cognito **ID token** as `Authorization: Bearer …`. |
| **How to verify** | **Manual:** Open the CloudFront URL in a private window. You should see a login form, not inventory data. Wrong password shows an error; correct credentials show the app and “Signed in as …”. **Indirect:** Without logging in, `test-auth` (below) must fail to fetch `/api/assets`. |

---

### 2. JWT authentication on the API

| | |
|--|--|
| **What it does** | Every API route (including `/health`) requires a valid Cognito JWT. Anonymous callers get **401** before Lambda runs. |
| **How it works** | API Gateway HTTP API uses a **JWT authorizer** bound to your Cognito user pool and SPA client. It reads `Authorization` and validates issuer, audience, and signature. Only then does API Gateway invoke Lambda. |
| **How to verify** | ```powershell .\deploy.ps1 -Action test-auth ``` Expect: `OK: unauthenticated request returned 401` (or **403**). **Manual:** In browser DevTools → Network, call `https://<your-cloudfront>/api/assets` without a Bearer token (or use curl). Expect **401**/**403**, not JSON asset data. After login, the same URL from the app should return **200** with data. |

---

### 3. API bypass protection (direct API Gateway URL blocked)

| | |
|--|--|
| **What it does** | Even if someone discovers the raw `execute-api.amazonaws.com` URL, they should not get a normal data API without going through CloudFront. |
| **How it works** | OpenTofu generates a random **origin verify secret**. CloudFront adds header `X-Origin-Verify: <secret>` on requests to the API origin. Lambda compares that header to `ORIGIN_VERIFY_SECRET`; mismatch → **403** `forbidden`. API Gateway still requires JWT for authenticated abuse; this test targets **unauthenticated** direct URL access. |
| **How to verify** | ```powershell .\deploy.ps1 -Action test-api-bypass ``` Expect: `OK: direct API Gateway call returned 401` or `403`. **Manual:** From `tofu output -raw api_gateway_endpoint`, open `{endpoint}/assets` in a browser. You should **not** see a successful JSON list of assets. |

---

### 4. Single origin (UI + API on CloudFront)

| | |
|--|--|
| **What it does** | Browser talks to one HTTPS site; API paths are `/api/*` on the same host. Reduces CORS misconfiguration and keeps cookies/tokens on one origin. |
| **How it works** | CloudFront has two origins: private **S3** (static UI) and **API Gateway** (custom origin). A CloudFront function strips the `/api` prefix before forwarding to API Gateway. The UI build sets `VITE_API_URL=/api`. |
| **How to verify** | **Manual:** After login, DevTools → Network: API calls go to `https://<cloudfront-domain>/api/...`, not directly to `execute-api`. **Automated:** `test-auth` uses the CloudFront `site_url` + `/api/assets`, not the API Gateway URL. |

---

### 5. Private UI bucket (not a public S3 website)

| | |
|--|--|
| **What it does** | HTML/JS is not readable via public S3 URLs; only CloudFront can fetch objects. |
| **How it works** | UI bucket has **Block Public Access** and a bucket policy allowing **only** the CloudFront distribution ARN (Origin Access Control). Users always hit CloudFront HTTPS. |
| **How to verify** | ```powershell $ui = tofu output -raw ui_bucket aws s3api get-public-access-block --bucket $ui ``` All four blocks should be `true`. **Manual:** Try `https://<ui-bucket>.s3.<region>.amazonaws.com/index.html` — expect **Access Denied** (not the app). The site should still load via CloudFront URL. |

---

### 6. Hardened data bucket (CSPM snapshot)

| | |
|--|--|
| **What it does** | Fixture data at rest is encrypted, not public, TLS-only for API access, and uploads without encryption are denied. |
| **How it works** | Data bucket: public access block, versioning, SSE-S3 (AES256), bucket policy **DenyInsecureTransport**, **DenyUnencryptedObjectUploads**, lifecycle on noncurrent versions. Lambda reads only `api/snapshot.json` via a narrow IAM policy. |
| **How to verify** | ```powershell $data = tofu output -raw data_bucket aws s3api get-bucket-encryption --bucket $data aws s3api get-public-access-block --bucket $data ``` Expect encryption enabled and public access blocked. **Operational:** After `.\deploy.ps1 -Action up`, Dashboard shows data — proves Lambda can read S3 with least privilege. |

---

### 7. Least-privilege Lambda IAM + sandbox permissions boundary

| | |
|--|--|
| **What it does** | The API Lambda can only read snapshot objects and write logs — not arbitrary AWS APIs. Role is capped by the org **permissions boundary**. |
| **How it works** | IAM role policy allows `s3:GetObject` on `arn:...:bucket/<prefix>/api/*` (and list where needed) plus CloudWatch Logs. `permissions_boundary_arn` from tfvars is attached to the role. Resources carry tags `owner`, `expires`, `purpose`. |
| **How to verify** | ```powershell aws iam get-role --role-name <prefix>-api-lambda --query 'Role.{Boundary:PermissionsBoundary,Arn:Arn}' aws iam list-role-policies --role-name <prefix>-api-lambda aws iam list-attached-role-policies --role-name <prefix>-api-lambda ``` Replace `<prefix>` with your deployment prefix (e.g. `cspm-nand01`). Confirm boundary ARN matches sandbox policy. **Tags:** `.\deploy.ps1 -Action verify-tags` lists resources tagged with your `owner` from tfvars. |

---

### 8. Read-only API + input limits

| | |
|--|--|
| **What it does** | API only serves read operations on synthetic snapshot data; query parameters are bounded to reduce abuse. |
| **How it works** | Lambda handler has no write/delete routes to customer systems. Pagination and string params use min/max limits (see `handler.py`). Data is loaded from S3 snapshot generated by `scripts/generate_snapshot.py` from public demo fixtures. |
| **How to verify** | **Manual:** Use the UI or authenticated GETs — only GET-style data endpoints respond. **Code review:** `lambda/api/handler.py` — no boto3 calls that mutate infrastructure. **Data:** `tofu output security_features` shows `synthetic_data_only = true`. |

---

### 9. Security headers on the UI (CloudFront)

| | |
|--|--|
| **What it does** | Browser gets HSTS, CSP, frame denial, XSS filter, referrer policy, and Permissions-Policy on HTML and static assets. |
| **How it works** | `aws_cloudfront_response_headers_policy` attached to CloudFront cache behaviors applies security headers on responses from S3 (and aligned behaviors). CSP allows scripts from `'self'`, Cognito for auth, and tight `connect-src`. |
| **How to verify** | ```powershell $site = (tofu output -raw site_url).TrimEnd('/') curl.exe -sI "$site/" ``` Look for: `strict-transport-security`, `content-security-policy`, `x-frame-options: DENY`, `x-content-type-options: nosniff`, `permissions-policy`. **Manual:** Browser DevTools → Network → document request → Response headers — same fields. |

---

### 10. Security headers on API responses (Lambda)

| | |
|--|--|
| **What it does** | JSON API responses are not cached by browsers (`no-store`), not framed (`X-Frame-Options: DENY`), and MIME-sniffing is disabled. |
| **How it works** | Every Lambda response from `_response()` sets `Cache-Control`, `Pragma`, `X-Content-Type-Options`, `X-Frame-Options`. |
| **How to verify** | After login, DevTools → Network → any `/api/...` response → check those headers. Or use curl with a valid Bearer token against CloudFront `/api/health` (must include JWT and go through CloudFront with origin header — easiest via browser session). |

---

### 11. API throttling

| | |
|--|--|
| **What it does** | Limits burst and steady request rate at API Gateway stage to reduce accidental or abusive traffic spikes. |
| **How it works** | Default stage `default_route_settings`: rate limit **50** req/s, burst **25** (see `infra/apigateway.tf`). |
| **How to verify** | **Console:** API Gateway → your HTTP API → Stages → `$default` → Throttling settings match tf/code. **Load test (careful in sandbox):** Very rapid parallel requests may eventually return **429**; only run if your mentor allows. |

---

### 12. Geo restriction (optional)

| | |
|--|--|
| **What it does** | If configured, only viewers in listed countries can load the site and `/api` via CloudFront. |
| **How it works** | `geo_country_codes` in `terraform.tfvars` (e.g. `["IN"]`) sets CloudFront `restrictions.geo_restriction`. |
| **How to verify** | ```powershell tofu output security_features ``` If `geo_restricted = true`, note `geo_countries`. **Manual:** Access from allowed country works; VPN from a blocked country should see CloudFront **403**. |

---

### 13. AWS WAF on CloudFront (optional)

| | |
|--|--|
| **What it does** | Edge rate limiting and AWS managed common rule set (when enabled) block obvious malicious patterns and high-volume IPs. |
| **How it works** | `enable_waf` attaches a WAF web ACL in `us-east-1` to the distribution: rate-based rule (e.g. 2000 requests per 5 minutes per IP) and optional `AWSManagedRulesCommonRuleSet`. |
| **How to verify** | ```powershell tofu output security_features ``` Expect `waf_enabled` / `waf_managed_rules` true if turned on in tfvars. **Console:** WAF & Shield → Web ACLs → your `*-cf-waf` ACL associated with the distribution. **Alarms:** If SNS is configured, sustained blocks may appear in WAF sampled requests or alarm email. |

---

### 14. Amazon GuardDuty (optional)

| | |
|--|--|
| **What it does** | Account-level threat detection for unusual API and network activity. |
| **How it works** | `enable_guardduty` enables a detector in the deployment region via OpenTofu. |
| **How to verify** | ```powershell tofu output security_features ``` → `guardduty_enabled`. **Console:** GuardDuty → Summary shows detector **ENABLED**. Findings may be empty in a quiet sandbox — enabled status is the check. |

---

### 15. S3 server access logging (optional)

| | |
|--|--|
| **What it does** | Records object access to UI/data buckets into a dedicated log bucket with short retention. |
| **How it works** | `enable_s3_access_logging` creates a log bucket and enables logging on UI/data buckets; lifecycle deletes old logs (e.g. 14 days). |
| **How to verify** | `security_features` → `s3_access_logging = true`. **Console:** S3 → UI bucket → Properties → Server access logging → target bucket name. After traffic, log objects appear under the logging prefix. |

---

### 16. Logging and retention

| | |
|--|--|
| **What it does** | API Gateway access logs and Lambda logs support incident review without indefinite retention cost. |
| **How it works** | API stage ships JSON access logs to CloudWatch; Lambda uses a log group with `log_retention_days` (default 14). Lambda logs include route, status, and Cognito `sub` on each request. |
| **How to verify** | ```powershell aws logs describe-log-groups --log-group-name-prefix "/aws/lambda/<prefix>" aws logs describe-log-groups --log-group-name-prefix "/aws/apigateway/<prefix>" ``` Sign in and use the app; open the Lambda log stream and confirm `request` lines with `route` and `status`. |

---

### 17. CloudWatch alarms and SNS email (optional)

| | |
|--|--|
| **What it does** | Email alert on API 5xx, Lambda errors, and (if WAF on) blocked requests. |
| **How it works** | Alarms publish to SNS topic; subscription uses `alarm_email` / budget email from tfvars. First deploy requires **Confirm subscription** in inbox. |
| **How to verify** | **Email:** Subscription confirmed for `nandana@netraom.io` or your `budget_email`. **Console:** CloudWatch → Alarms → alarms named with your prefix in OK/INSUFFICIENT_DATA (normal when healthy). |

---

### 18. Monthly cost budget

| | |
|--|--|
| **What it does** | AWS Budgets emails at configured thresholds so a forgotten sandbox does not surprise you. |
| **How it works** | `monthly_budget_usd` and `budget_email` in tfvars; alerts at 50% and 80% of limit. |
| **How to verify** | **Console:** AWS Billing → Budgets → budget for your account/owner tag. Confirm notification emails match tfvars. |

---

### 19. Cognito pool hardening

| | |
|--|--|
| **What it does** | Strong passwords, admin-only user creation, optional MFA, token revocation, shorter refresh token lifetime. |
| **How it works** | User pool policies in `infra/cognito.tf`; demo user password set at deploy via `admin-set-user-password` (value from tfvars, not in git). MFA can be enabled per user in console for demos. |
| **How to verify** | **Manual:** Self-sign-up should **not** exist (only admin-created users). **MFA:** Cognito console → user → assign software token MFA → sign-in flow asks for TOTP. **Secrets:** Confirm `infra/terraform.tfvars` is gitignored and not committed. |

---

### 20. No long-lived AWS access keys in the repo

| | |
|--|--|
| **What it does** | Reduces risk of leaked static `AKIA…` keys in code or history. |
| **How it works** | Operators use **SSO** (`aws sso login`). `scripts/scan_secrets.py` scans the tree for `AKIA` patterns and fails the security action if found. |
| **How to verify** | ```powershell .\deploy.ps1 -Action security ``` Expect secret scan to pass (no AKIA in tracked files). Deploy/destroy only works after SSO — no keys in tfvars. |

---

### 21. Infrastructure validation and policy scanning

| | |
|--|--|
| **What it does** | Catches malformed OpenTofu and (if installed) common misconfigurations before you rely on them. |
| **How it works** | `security` action runs `tofu fmt -check`, `tofu validate`, optional `tflint` and `checkov` on `infra/`. |
| **How to verify** | ```powershell .\deploy.ps1 -Action security ``` Fix any reported errors; optional tools may be skipped if not installed. |

---

### 22. Teardown and ownership tags

| | |
|--|--|
| **What it does** | One-command destroy and tag-based inventory so nothing billable is left after the lab. |
| **How it works** | `deploy.ps1 -Action down` runs `tofu destroy`. Provider `default_tags` set `owner`, `expires`, `purpose`. PoC buckets use `force_destroy` where appropriate. |
| **How to verify** | After `down`: ```powershell .\deploy.ps1 -Action verify-tags ``` Should return few or no resources for your `owner`. CloudFront URL should stop working. **Cost:** Billing dashboard trends toward zero for removed services. |

---

## Command cheat sheet

| Goal | Command |
|------|---------|
| Full security smoke test | `.\deploy.ps1 -Action test-all` |
| Unauthenticated API blocked | `.\deploy.ps1 -Action test-auth` |
| Direct API GW URL blocked | `.\deploy.ps1 -Action test-api-bypass` |
| IaC validate + secret scan | `.\deploy.ps1 -Action security` |
| URLs, Cognito ids, flags | `.\deploy.ps1 -Action outputs` |
| Enabled optional controls | `tofu output security_features` (in `infra/`) |
| Resources by owner tag | `.\deploy.ps1 -Action verify-tags` |

---

## What this deployment does **not** include

Useful for scoping tests and future work:

- **Role-based access control** (viewer vs admin) inside the app — one demo user today.
- **CI/CD** — deploy is manual via `deploy.ps1`.
- **WAF/GuardDuty** — off unless enabled in `terraform.tfvars` (see `security_features`).

For a one-line mapping to the lab playbook, see also **`SECURITY.md`**.