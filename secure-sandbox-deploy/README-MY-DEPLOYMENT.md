# My CSPM sandbox deployment (Nandana)

Personal record of what I built for the **netraom-cloud-deploy-lab** challenge: a **secure, low-cost** cloud slice of the CSPM graph demo with synthetic data only.

---

## What I did (summary)

1. Used the lab repo plus the **`secure-sandbox-deploy`** package (OpenTofu + Lambda + Cognito + CloudFront).
2. Signed into the Netraom **sandbox** AWS account with SSO (CLI profile `sandbox-asm`, role **SandboxDeveloper**).
3. Created **`infra/terraform.tfvars`** with my account, region, and permissions boundary.
4. Ran **`.\deploy.ps1 -Action up`** to create infrastructure, upload API data, and publish the UI.
5. Verified **security**: unauthenticated API calls return **401** (`.\deploy.ps1 -Action test-auth`).

The full local demo (Postgres, Neo4j, unconstrained SQL/Cypher) still runs with **Docker** on my laptop. The **cloud** site is the **enterprise CSPM UI**: dashboard KPIs/charts, trust graph, attack paths, risk analytics, security posture (what-if), inventory + drawer, findings, audit logs, learn labs on snapshots — **`aws`** lab (~8 assets) and **`enterprise`** (~500) switchable by **admin** (confirm + step-up). See [docs/FEATURES-ADDED.md](docs/FEATURES-ADDED.md).

---

## Live application (until teardown)

| Item | Value |
|------|--------|
| **Website** | https://d3f0kl0ip7rmi4.cloudfront.net/ |
| **Login username** | `demo@nandana.sandbox` |
| **Login password** | Stored in `infra/terraform.tfvars` → `demo_user_password` (not committed to git) |
| **AWS account** | `838410855943` |
| **Region** | `ap-south-2` |
| **CLI profile** | `sandbox-asm` |
| **Resource prefix** | `cspm-nand01-*` (buckets, Lambda, Cognito, etc.) |

After destroy, the CloudFront URL will stop working.

---

## Architecture (high level)

```text
Browser
   │  HTTPS
   ▼
CloudFront  ──► S3 (private UI, OAC)
   │
   │  /api/*  (Authorization: Bearer JWT)
   ▼
API Gateway (HTTP API, JWT authorizer → Cognito)
   ▼
Lambda (read-only API, IAM boundary, narrow S3 read)
   ▼
S3 data bucket (snapshot.json, encryption, TLS-only policy)
```

**Login:** React UI → Cognito `USER_PASSWORD_AUTH` → ID token sent to `/api/*` on the same CloudFront origin.

---

## Security features I applied

These map to our **Security Features Playbook** and lab **good habits**:

| Control | Implementation |
|---------|----------------|
| Login required | Cognito + `LoginGate` on the UI |
| API not public | API Gateway JWT authorizer; `test-auth` expects 401 without token |
| No direct API URL | CloudFront `X-Origin-Verify` + Lambda check; `test-api-bypass` on raw API GW URL |
| Least privilege IAM | Lambda role: read one S3 prefix + logs only |
| Lambda concurrency cap | Optional (off in sandbox; API throttling still applies) |
| Sandbox boundary | `permissions_boundary_arn` on Lambda role |
| Resource tags | `owner`, `expires`, `purpose` via OpenTofu default tags |
| S3 hardened | BPA, SSE-S3, versioning, TLS-only, ownership enforced, deny unencrypted uploads (data), lifecycle on old versions |
| UI not public bucket | S3 private + CloudFront OAC |
| Security headers | CloudFront CSP/HSTS/XSS/Permissions-Policy; API `no-store` + frame deny |
| Cognito hardening | Optional TOTP MFA, token revocation, shorter refresh (7d) |
| Geo restriction | Optional `geo_country_codes` in tfvars (free; e.g. `["IN"]`) |
| API throttling | API Gateway stage rate/burst limits |
| Logging | CloudWatch log groups (14-day retention) |
| Alarms | Lambda errors + API 5xx alarms |
| Budget | Monthly budget with email at 50% / 80% |
| No access keys | SSO only (`aws sso login`) |
| Synthetic data only | Snapshot from demo fixtures; no customer data |
| Teardown | `deploy.ps1 -Action down` + tag verification |

| WAF + managed rules | Edge rate limit + AWS common rule set (`enable_waf = true`) |
| GuardDuty | Threat detection (`enable_guardduty = true`) |
| S3 access logging | 14-day log bucket |
| Email alarms | SNS on 5xx / Lambda errors / WAF blocks |
| Geo India | `geo_country_codes = ["IN"]` |
| Judge proof | `.\deploy.ps1 -Action test-all` |

See **`HOW-TO-RUN.md`** for simple deploy steps. To save money, set `enable_waf` and `enable_guardduty` to `false`.

---

## Repository layout (what I used)

```text
netraom-cloud-deploy-lab-main/
  secure-sandbox-deploy/
    deploy.ps1              ← main up/down/test commands
    infra/                  ← OpenTofu (AWS resources)
    lambda/api/             ← read-only API handler
    ui-overlay/             ← Cognito login + JWT on API calls
    scripts/                ← snapshot generator, secret scan, API patch
    README.md               ← technical deploy guide
    SECURITY.md             ← control mapping
    infra/terraform.tfvars  ← my settings (local, gitignored)

C:\Users\nanda\Downloads\netraom-cspm-graph-demo\   ← demo app source for UI + fixtures
```

---

## Commands I use (cheat sheet)

### Sign in (each day / after sleep)

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
aws sts get-caller-identity
```

**Do not** run `aws configure sso` again unless IT resets access. My SSO start URL is already in `%USERPROFILE%\.aws\config`.

### Deploy or update

```powershell
cd C:\Users\nanda\Downloads\netraom-cloud-deploy-lab-main\netraom-cloud-deploy-lab-main\secure-sandbox-deploy
.\deploy.ps1 -Action up
```

Run from **`secure-sandbox-deploy`**, not from `infra\`.

### Security evidence

```powershell
.\deploy.ps1 -Action test-auth
.\deploy.ps1 -Action test-api-bypass
.\deploy.ps1 -Action security
.\deploy.ps1 -Action outputs
```

### Destroy (when lab is finished)

```powershell
.\deploy.ps1 -Action down
.\deploy.ps1 -Action verify-tags
```

---

## Problems I hit (and fixes)

| Issue | Cause | Fix |
|-------|--------|-----|
| `Invalid start url` | Used example URL `your-org.awsapps.com` | Use real URL from `~\.aws\config` |
| `deploy.ps1` not found | Ran script from `infra\` folder | Run from `secure-sandbox-deploy\` |
| Missing `terraform.tfvars` | File not created | Copy from `terraform.tfvars.example` and fill in |
| SSO configure failed | Typed account ID at **registration scopes** | Press Enter for default `sso:account:access`; use existing profile `sandbox-asm` |
| UI build failed first time | TypeScript on Learn pages | `deploy.ps1` uses `vite build` only for cloud UI |

---

## What I did **not** put in the cloud (on purpose)

- Postgres, Neo4j, Adminer, Learn / SQL / Cypher labs  
- Full **enterprise** fixture pipeline (cloud uses pre-built **aws** snapshot)  
- WAF, Macie, Security Hub org rollout  
- CI/CD pipeline (manual `deploy.ps1` for PoC)  

I can still demo Learn features **locally** with `docker compose` in `netraom-cspm-graph-demo`.

---

## Cost

Designed to be **cheap**: serverless + no NAT + no always-on VMs. Expected **roughly $1–10/month** if left up with light use; less if destroyed when idle. Budget alert configured at **$25/month** in `terraform.tfvars`.

---

## Lab deliverables still to attach (templates in parent repo)

- [ ] `06-templates/design-note.md` — choices and diagram  
- [ ] `06-templates/threat-model.md` — entry points and top risks  
- [ ] `06-templates/cost-worksheet.md` — estimate vs actual  
- [ ] `06-templates/runbook.md` — deploy / debug notes  
- [ ] `07-reflect/README.md` — reflection  
- [ ] Screenshots: login, Dashboard, Findings, `test-auth` output  

---

## References

- Lab brief: `01-brief/README.md`  
- Sandbox limits: `00-start-here/fixed-limits.md`  
- Secure deploy details: `secure-sandbox-deploy/README.md`, `SECURITY.md`  

---

*Last updated: December 2025 — deployment `cspm-nand01` in account `838410855943`, region `ap-south-2`.*