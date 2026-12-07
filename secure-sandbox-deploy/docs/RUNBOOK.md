# Runbook — CSPM Trust Graph (cloud sandbox)

Operational guide for **deploy, day-2 checks, incidents, and teardown**.  
Commands assume PowerShell, profile **`sandbox-asm`**, and working directory **`secure-sandbox-deploy`** (not `infra\`).

Get current URLs from deploy outputs — do not rely on old CloudFront hostnames in notes:

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
.\deploy.ps1 -Action outputs
```

---

## 1. Standard operations

### Deploy or update (full stack)

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
aws sts get-caller-identity
.\deploy.ps1 -Action up
```

Wait 2–3 minutes after success. Hard refresh browser (`Ctrl+Shift+R`). Confirm SNS email subscription on first deploy with new alarms.

### Upload snapshots only

When fixture/snapshot scripts changed but infra and UI did not:

```powershell
.\deploy.ps1 -Action data-only
```

If **Lambda code** or **`learn_pack.json`** changed, use **`up`** (Lambda zip must rebuild).

### Show configuration

```powershell
.\deploy.ps1 -Action outputs
cd infra
tofu output security_features
cd ..
```

### Security proof (lab / mentor)

```powershell
.\deploy.ps1 -Action test-all
```

Optional with admin JWT checks:

```powershell
$env:CSPM_ADMIN_USER = "demo@nandana.sandbox"
$env:CSPM_ADMIN_PASS = "<from terraform.tfvars>"
.\security-tests\smoke.ps1
```

Never commit or paste real passwords into chat logs.

### Destroy

```powershell
.\deploy.ps1 -Action down
.\deploy.ps1 -Action verify-tags
```

Keep local `infra\terraform.tfvars` and `terraform.tfstate` if you will redeploy from this machine.

---

## 2. Health checks (“is it working?”)

**Automated**

- `.\deploy.ps1 -Action test-auth` → unauthenticated `/api/assets` returns **401**
- `.\deploy.ps1 -Action test-all` → full pack completes without FAIL

**Manual (browser, as admin)**

1. Sign in at `site_url` from outputs.
2. Dashboard: **role admin**, active fixture shown, counts non-zero after load.
3. **Use enterprise (~500 assets)** → counts increase.
4. Inventory → open an asset → normalized panel + neighborhood graph (enterprise assets need enterprise fixture).
5. Learn → Raw → normalized → JSON in both panels (not stuck on Loading).

**Manual (API)**

After login, DevTools → Network → any `/api/...` request:

- Request header: `Authorization: Bearer …`
- Response: `Content-Type` JSON, not HTML
- `/api/me` body: `"role": "admin"` for demo admin user

---

## 3. Logs and where to look

**CloudWatch log groups** (replace prefix if your `name_suffix` differs):

- Lambda API: `/aws/lambda/cspm-nand01-api`
- API Gateway: `/aws/apigateway/cspm-nand01`

```powershell
aws logs tail /aws/lambda/cspm-nand01-api --since 30m --profile sandbox-asm
```

Lambda logs include `route`, `status`, and Cognito `sub` per request.

**S3 data**

```powershell
aws s3 ls s3://cspm-nand01-data/api/snapshots/
aws s3 cp s3://cspm-nand01-data/api/active_fixture.json -
```

**Cognito groups (RBAC)**

```powershell
aws cognito-idp admin-list-groups-for-user `
  --user-pool-id <from tofu output cognito_user_pool_id> `
  --username demo@nandana.sandbox
```

---

## 4. Incident response (symptom → fix)

### Deploy fails during snapshot build

**Symptom:** Python errors, missing modules (`networkx`, `pydantic`, etc.).

**Fix:** Install deps for the demo backend on the deploy machine:

```powershell
pip install networkx pydantic sqlalchemy
```

Re-run `.\deploy.ps1 -Action up`.

---

### Deploy fails on `tofu apply` (IAM / credentials)

**Symptom:** AccessDenied, no valid credentials, wrong account.

**Check:**

```powershell
aws sts get-caller-identity
```

**Fix:** `aws sso login --profile sandbox-asm`, `$env:AWS_PROFILE = "sandbox-asm"`. Verify `account_id`, `permissions_boundary_arn`, and `owner` in `terraform.tfvars`. Ensure boundary ARN matches sandbox policy path.

---

### Deploy fails with “already exists” (bucket, Cognito, WAF, …)

**Symptom:** OpenTofu tries to create resources that exist in AWS.

**Cause:** Missing or wrong `terraform.tfstate` (e.g. new clone path).

**Fix:** Copy `terraform.tfstate` (and backup) from the machine/folder that last deployed. Do not run blind `apply` on a fresh folder without state. Import is possible but copying state is the usual lab fix.

---

### Site loads but API returns 401 after login

**Symptom:** Login works then errors; Network shows 401 on `/api/*`.

**Causes:** Expired ID token (1 hour); session cleared; wrong pool/client in UI build.

**Fix:** Sign out and sign in. Re-run `.\deploy.ps1 -Action up` so UI build gets current `cognito_*` outputs from OpenTofu.

---

### API returns 403 with valid login

**Symptom:** 403 on some routes.

**Causes:**

- Calling **API Gateway URL** directly (origin header missing) — expected for bypass tests.
- **Viewer** calling `POST /admin/active-fixture` — expected.

**Fix:** Use **CloudFront `site_url` only**. Admins switch fixtures; viewers browse read-only.

---

### Dashboard shows **viewer** for demo admin

**Symptom:** Fixture buttons disabled; `/api/me` shows `"role": "viewer"` but Cognito has `admin` group.

**Cause:** JWT `cognito:groups` claim parsed incorrectly (fixed in Lambda).

**Fix:** Deploy latest Lambda (`.\deploy.ps1 -Action up`). Sign out and sign in. Confirm `/api/me` returns `"role": "admin"`.

---

### Graph error: “Unexpected token '<' … not valid JSON”

**Symptom:** Asset page neighborhood fails; JSON parse error mentioning `<!doctype`.

**Cause:** API returned HTML (often CloudFront custom error page on 404) — missing graph routes or stale deploy.

**Fix:** `.\deploy.ps1 -Action up`, hard refresh. In DevTools, `/api/graph/nodes/.../neighborhood` must return JSON.

---

### Learn pages stuck on “Loading…”

**Symptom:** Learn → Raw → normalized never fills.

**Cause:** `/learn/*` not on Lambda or missing `learn_pack.json` in deployment package.

**Fix:** Full `.\deploy.ps1 -Action up` (not only `data-only`).

---

### UI shows no inventory / zero findings

**Symptom:** Empty Dashboard or lists.

**Check:**

```powershell
aws s3 ls s3://cspm-nand01-data/api/snapshots/
```

**Fix:** `.\deploy.ps1 -Action data-only` or full `up`. On Dashboard, select correct fixture (**enterprise** for large estate).

---

### Graph empty (no nodes) but no HTML error

**Symptom:** “Single-node neighborhood” or empty graph on an asset.

**Cause:** Asset exists only in **enterprise** snapshot but active fixture is **aws** (or opposite).

**Fix:** As **admin**, Dashboard → **Use enterprise (~500 assets)**. Re-open asset.

---

### Viewer can switch fixtures (should not)

**Symptom:** Non-admin can POST active fixture.

**Check:** `GET /api/me` for role and groups. Users with **no** groups are treated as admin fallback — assign them explicitly to **viewer**.

**Fix:**

```powershell
.\scripts\assign-cognito-group.ps1 -Username teammate@alias.sandbox -Group viewer
```

User must **sign out and sign in** for new groups in JWT.

---

### Stale UI after deploy

**Symptom:** Old JavaScript, old behaviour.

**Fix:** Hard refresh. `deploy.ps1` invalidates CloudFront on UI sync; wait 1–2 minutes or run `up` again.

---

### WAF / geo block

**Symptom:** 403 from CloudFront for some viewers.

**Check:** `tofu output security_features` → `geo_restricted`, `geo_countries`.

**Fix:** Adjust `geo_country_codes` in tfvars or test from allowed region (e.g. India if `IN` only).

---

## 5. Adding users (lab teammates)

**Extra logins:** define in `terraform.tfvars`:

- `additional_cognito_users = { "user@alias.sandbox" = "Temp-Password-…" }`
- `cognito_viewer_usernames = ["user@alias.sandbox"]` for read-only

Then `.\deploy.ps1 -Action up`.

**Or** use `scripts\add-website-user.ps1` / `assign-cognito-group.ps1` per script comments.

---

## 6. Prefix and naming

Default resource prefix example: **`cspm-nand01`** (`cspm-` + `name_suffix` from tfvars). Log groups, Lambda name, and buckets use this prefix. If your suffix differs, replace in log paths and S3 bucket names in commands above.

---

## 7. Debug log (team notes)

| Date | Symptom | Result / fix |
|------|---------|----------------|
| 2026-12-06 | Wrong AWS profile name | Use `sandbox-asm` from `~\.aws\config`, not example URLs |
| 2026-12-06 | Deploy from `infra\` | Run `deploy.ps1` from `secure-sandbox-deploy` |
| 2026-12-06 | Missing state on new folder | Copy `terraform.tfstate` from prior deploy path |
| 2026-12-06 | Graph HTML parse error | Deploy Lambda + graph routes; invalidate CF |
| 2026-12-06 | Admin shown as viewer | Fix JWT group parsing; re-login |

Append rows as you find new issues.

---

## 8. Related documents

- [HOW-TO-RUN.md](../HOW-TO-RUN.md) — short deploy steps  
- [SECURITY-FEATURES-GUIDE.md](../SECURITY-FEATURES-GUIDE.md) — control verification  
- [../../explaination_doc.md](../../explaination_doc.md) — mentor narrative  
- [../../SYSTEM-DESIGNS.md](../../SYSTEM-DESIGNS.md) — architecture  