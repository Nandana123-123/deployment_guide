# How to run and deploy (simple)

This is your **secure CSPM Trust Graph** site on AWS: Cognito login → **12-section enterprise UI** (dashboard, inventory, trust graph, findings, attack paths, risk, security posture, learn labs, audit, settings).  
Nothing runs on your laptop in production except **deploy commands**. The **live app** is on **CloudFront**.  
**Feature walkthrough:** [docs/FEATURES-ADDED.md](docs/FEATURES-ADDED.md)

---

## What you need once

1. **Tools:** OpenTofu, AWS CLI, Node.js 20+, Python 3.11+
2. **Repos on your PC:**
   - This lab folder: `secure-sandbox-deploy`
   - Demo UI source: `netraom-cspm-graph-demo` (default path: `C:\Users\nanda\Downloads\netraom-cspm-graph-demo`)
3. **Config file:** `infra/terraform.tfvars` (you already have one)

---

## Every time you deploy (3 steps)

### Step 1 — Log in to AWS

Open **PowerShell**:

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
aws sts get-caller-identity
```

You should see account `838410855943` and role **SandboxDeveloper**.

### Step 2 — Go to the deploy folder

```powershell
cd C:\Users\nanda\Downloads\netraom-cloud-deploy-lab-main\netraom-cloud-deploy-lab-main\secure-sandbox-deploy
```

**Important:** run scripts from `secure-sandbox-deploy`, **not** from `infra`.

### Step 3 — Deploy (one command)

```powershell
.\deploy.ps1 -Action up
```

This will:

1. Build demo data (`snapshot.json`)
2. Create/update AWS (Cognito, CloudFront, API, S3, WAF, GuardDuty, …)
3. Upload data and build the React UI
4. Print your **website URL** and **demo username**

First deploy or new alarms: check email **nandana@netraom.io** and **confirm the AWS SNS subscription** (CloudWatch alerts).

Wait **2–3 minutes** after deploy for CloudFront, then open the URL in the browser.

---

## How to **use** the website (not deploy)

1. Open the **site URL** from deploy output (or `.\deploy.ps1 -Action outputs`).
2. Log in:
   - **Username:** `demo@nandana.sandbox`
   - **Password:** value of `demo_user_password` in `infra/terraform.tfvars`
3. Explore **Dashboard** (KPIs + charts), switch **enterprise** fixture (admin + step-up), open **Trust Graph** and **Security Posture** (what-if).

You can run `.\deploy.ps1` from **`secure-sandbox-deploy`** or **`infra`** (forwards to parent script).

**Optional:** In Cognito you can turn on **MFA (authenticator app)** for the demo user — good for judges.

**Local-only labs** (Learn / SQL / Neo4j): use Docker on your PC with `netraom-cspm-graph-demo` — not in this cloud deploy.

---

## Prove security (for lab / 1st prize checklist)

```powershell
.\deploy.ps1 -Action test-all
```

This checks:

- API returns **401** without login token
- Direct API Gateway URL is **not** a public shortcut
- Terraform validation + secret scan (if Checkov/tflint installed)

Show judges: screenshot of this output + login screen + `tofu output security_features`.

---

## Update after code changes

Same as deploy:

```powershell
.\deploy.ps1 -Action up
```

---

## Tear down (save money)

```powershell
.\deploy.ps1 -Action down
.\deploy.ps1 -Action verify-tags
```

---

## Cost note (honest)

| Feature | Rough extra cost |
|---------|------------------|
| Geo India only | $0 |
| S3 access logs (14-day delete) | Cents |
| SNS email alarms | $0 |
| **WAF + managed rules** | ~$5–10+/month |
| **GuardDuty** | Low $/month (often a few dollars in a tiny sandbox) |

To go **cheaper**, set in `infra/terraform.tfvars`:

`enable_waf = false` and `enable_guardduty = false` — you still keep login, JWT, origin secret, geo, and headers.

---

## Quick command cheat sheet

| Goal | Command |
|------|---------|
| Deploy / update | `.\deploy.ps1 -Action up` |
| Show URL & settings | `.\deploy.ps1 -Action outputs` |
| Security proof | `.\deploy.ps1 -Action test-all` |
| Destroy | `.\deploy.ps1 -Action down` |

See `SECURITY.md` for the full control list.