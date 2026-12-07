# Security checklist mapping (wiki-style hardening)

How this **cloud CSPM demo** implements common wiki guidance. View live status under **Security → Platform security controls** after deploy.

| Practice | Status in this project |
|----------|-------------------------|
| **Password hashing (bcrypt/Argon2/PBKDF2)** | **Cognito** — passwords never touch our app code or database; AWS hashes with industry-standard algorithms (not MD5/SHA-1). |
| **Login rate limit / lockout** | Cognito lockout, SPA backoff (5 fails → 15 min), API Gateway throttle, per-user API velocity (DynamoDB), optional WAF IP rate limit. |
| **Two-factor authentication** | Cognito **optional TOTP MFA** (`mfa_configuration = OPTIONAL`). Users enroll via AWS Console → User pool → Users → MFA. |
| **HttpOnly / Secure / SameSite cookies** | SPA uses **Cognito tokens in `sessionStorage`** + **HTTPS-only CloudFront** (not cookie sessions). HttpOnly session cookies would require a BFF/login proxy; CSRF uses HMAC headers instead of cookies. |
| **Session ID regeneration after login** | **New Cognito tokens** on each sign-in; **new CSRF token** via `GET /security/csrf`; `GlobalSignOut` on logout. |
| **Parameterized queries / ORM** | Local: **SQLAlchemy ORM**. Cloud API: **read-only S3 JSON** (no SQL). Learn SQL lab: **SQLite SELECT-only** with forbidden DDL/DML keywords. |
| **XSS / output encoding** | **React** default escaping; **CloudFront CSP**; API rejects HTML/script patterns in query params. No user-supplied Markdown/HTML renderer. |
| **CSRF** | **`X-CSRF-Token`** required on all **POST/PUT/PATCH/DELETE** API routes (HMAC tied to JWT `sub`). |
| **Server-side access control** | **JWT authorizer** on API Gateway; **`admin` / `viewer`** groups; admin-only fixture switch and audit log. |
| **Secrets in env, not git** | `terraform.tfvars` gitignored; Lambda env for HMAC secrets; `scan_secrets.py` in `deploy.ps1 -Action security`. **Rotate** if anything was ever committed. |
| **File uploads** | **No upload endpoints** in this app. |
| **Security headers** | CloudFront: **CSP, HSTS, X-Frame-Options DENY, nosniff, Permissions-Policy**; Lambda JSON responses: **no-store, X-Frame-Options**. |
| **Dependency audit** | `npm audit` + `pip-audit` (when installed) run in `deploy.ps1 -Action security`. |
| **Debug off in production** | Lambda returns generic `"internal error"`; local API disables `/docs` when `CSPM_ENV=production`. |
| **No `.db` in git** | Root `.gitignore` includes `*.db`, `*.sqlite`. |

Optional: set `enable_cognito_advanced_security = true` in `terraform.tfvars` for Cognito **Advanced Security (AUDIT)** risky-login detection.