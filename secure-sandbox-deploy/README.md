# Secure sandbox deploy (CSPM graph demo)

End-to-end **OpenTofu** deployment with the security controls from your playbook: Cognito login, JWT-protected API, private S3 + CloudFront (OAC), hardened data bucket, least-privilege Lambda roles with sandbox boundary, security scans, and one-command teardown helpers.

Enterprise **CSPM Trust Graph** UI on CloudFront: dashboard KPIs/charts, trust graph, attack paths, risk analytics, security posture (what-if), inventory, findings, audit logs, learn labs (snapshot-backed SQL/graph templates). Synthetic **`aws`** and **`enterprise`** fixtures; admins switch active dataset with step-up auth. Postgres/Neo4j full labs remain **local Docker** optional.

**Demo guide:** [docs/FEATURES-ADDED.md](docs/FEATURES-ADDED.md)

## Prerequisites

1. **Sandbox AWS access** — `SandboxDeveloper` via SSO (see lab `00-start-here`).
2. **Tools** — OpenTofu, AWS CLI v2, Node.js 20+, Python 3.11+, optional: `make`, `checkov`, `tflint`, `gitleaks`.
3. **Repos on disk** (defaults assumed below):
   - This lab repo
   - [`netraom-cspm-graph-demo`](https://github.com/netraom/netraom-cspm-graph-demo) at `../../netraom-cspm-graph-demo` relative to this folder, or set `CSPM_DEMO_ROOT`.

## Step 0 — Sign in (do this first)

```powershell
aws configure sso   # once
aws sso login --profile <your-profile>
$env:AWS_PROFILE = "<your-profile>"
aws sts get-caller-identity
```

You should see your account id and a role name containing `SandboxDeveloper`.

## Step 1 — Configure variables

```powershell
cd secure-sandbox-deploy\infra
copy terraform.tfvars.example terraform.tfvars
# Edit: owner, name_suffix, account_id, aws_profile
```

Get the permissions boundary ARN from [fixed-limits.md](../00-start-here/fixed-limits.md):

`arn:aws:iam::<account-id>:policy/netraom/netraom-sandbox-boundary`

## Step 2 — Generate API snapshot (no Docker required)

```powershell
cd ..\scripts
python generate_snapshot.py --demo-root "C:\Users\nanda\Downloads\netraom-cspm-graph-demo"
```

Writes `..\lambda\api\data\snapshot.json` (synthetic `aws` fixture + combo findings).

## Step 3 — Deploy infrastructure

From `secure-sandbox-deploy`:

```powershell
.\deploy.ps1 -Action up
```

This runs `tofu init/apply`, packages the Lambda, uploads the snapshot to S3, builds the UI with Cognito settings, syncs the UI to S3, and invalidates CloudFront.

## Step 4 — Log in and verify

1. Open the **CloudFront URL** from `tofu output`.
2. Sign in with the **demo user** (outputs show username; password is in `terraform.tfvars` — change after first login in real use).
3. Confirm login → **Dashboard** (KPIs/charts) → **Trust Graph** → **Security Posture** load.

Deploy from this folder or from `infra\` (wrapper): `.\deploy.ps1 -Action up`

## Step 5 — Security proof commands

```powershell
.\deploy.ps1 -Action test-auth      # curl API without token → expect 401
.\deploy.ps1 -Action test-api-bypass # raw API Gateway URL without JWT → expect 401/403
.\deploy.ps1 -Action security       # validate, tflint, checkov, secret scan
.\deploy.ps1 -Action verify-tags    # after destroy, should list nothing
```

Fill in [../06-templates/threat-model.md](../06-templates/threat-model.md) and attach command output to your checklist.

## Teardown

```powershell
.\deploy.ps1 -Action down
.\deploy.ps1 -Action verify-tags
```

## Architecture (summary)

```mermaid
flowchart LR
  Browser --> CF[CloudFront HTTPS]
  CF --> UI[S3 UI bucket OAC]
  CF --> API[API Gateway JWT]
  API --> L[Lambda API role narrow]
  L --> DATA[S3 data bucket TLS-only]
  Browser --> COG[Cognito login]
  COG --> Browser
```

## What is not in this PoC (document in design note)

- Full Postgres/Neo4j backend in cloud (use Docker locally for Learn labs).
- WAF managed rule sets (optional variable `enable_waf`).
- Macie / Security Hub org rollout.

See [SECURITY.md](SECURITY.md) for control mapping.