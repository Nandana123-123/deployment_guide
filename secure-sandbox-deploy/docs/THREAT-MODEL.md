# STRIDE threat model (T2)

| Component | Threat | Mitigation | Test |
|-----------|--------|------------|------|
| Cognito login | Credential stuffing | Client lockout, Cognito password policy (12+), optional WAF | `test-all`, T1-login |
| Browser session | Token theft (XSS) | CSP headers, React escaping, short-lived tokens | T1-session |
| API Lambda | CSRF / forged writes | HMAC CSRF, JWT authorizer | `test_csrf.py`, T1-csrf |
| API Lambda | Direct API bypass | CloudFront origin-verify secret | `test-api-bypass`, T1-origin |
| Admin actions | Stolen admin session | Step-up (`auth_time`), RBAC, audit | `test_step_up.py`, T1-stepup |
| S3 data | Public exposure | Private buckets, OAC, KMS SSE | `test-all` |
| Audit log | Tampering | DynamoDB TTL, no client writes | T1-logs |
| Decoy assets | Snooping | Honeytokens (`honeypot.py`) | `test_honeypot.py` |

See [FUTURE_FINAL.md](../../FUTURE_FINAL.md) for the full upgrade catalog.

**RBAC:** only Cognito group `admin` (or Lambda `ADMIN_USERNAMES`) can switch fixtures. New users default to `viewer`. Sign out/in after group changes.
