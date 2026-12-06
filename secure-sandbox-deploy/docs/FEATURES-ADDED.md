# Features added (on top of Nandana’s deploy)

## 1. Second fixture in the cloud

- Snapshots: **`aws`** (toxic SSH lab) and **`enterprise`** (~500 generated assets).
- Stored in S3: `api/snapshots/aws.json`, `api/snapshots/enterprise.json`.
- Admins switch default with **Dashboard** buttons or `POST /api/admin/active-fixture`.
- Readers can also pass `?fixture=enterprise` on GET routes.

Build locally: `.\deploy.ps1 -Action snapshot` then `data-only` or full `up`.

## 2. Automated security proof pack

`security-tests\smoke.ps1` checks:

- Unauthenticated `/api/assets` and `/api/health` → **401**
- Direct API Gateway (if tofu state present) → **401/403**
- Admin JWT can GET data and POST fixture switch
- Viewer JWT GET data, POST switch → **403**

```powershell
$env:CSPM_ADMIN_USER = "demo@nandana.sandbox"
$env:CSPM_ADMIN_PASS = "<from Nandana>"
$env:CSPM_VIEWER_USER = "mihika@mihika.sandbox"
$env:CSPM_VIEWER_PASS = "<your password>"
.\security-tests\smoke.ps1
# or
.\deploy.ps1 -Action test-all
```

## 3. Viewer vs admin

| Role | Cognito group | Can read dashboard | Can switch aws/enterprise |
|------|---------------|--------------------|---------------------------|
| admin | `admin` | yes | yes |
| viewer | `viewer` | yes | **403** |

```powershell
.\scripts\assign-cognito-group.ps1 -Username "demo@nandana.sandbox" -Group admin
.\scripts\assign-cognito-group.ps1 -Username "mihika@mihika.sandbox" -Group viewer
```

Sign **out and in** after group change (JWT must include `cognito:groups`).

## 4. Runbook + threat model

- `docs/RUNBOOK.md`
- `docs/THREAT-MODEL.md`
