<<<<<<< HEAD
# CSPM Trust Graph — Project Documentation

**Repository:** `deployment_guide` (netraom cloud deploy lab)  
**Author / owner tag:** nandana (sandbox deployment `cspm-nand01`)  
**Last updated:** December 2026  

**Related docs:** [explaination_doc.md](explaination_doc.md) · [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md) · [secure-sandbox-deploy/HOW-TO-RUN.md](secure-sandbox-deploy/HOW-TO-RUN.md)

---

## 1. Project Introduction

This project delivers a **Cloud Security Posture Management (CSPM) Trust Graph** demo: a web application that shows **cloud inventory**, **misconfiguration findings**, and **multi-hop “toxic combination” risks** on a trust graph. Data is **synthetic only** (lab fixtures), suitable for teaching and sandbox proofs—not production customer scanning.

The repository combines:

1. **Application** (`netraom-cspm-graph-demo`) — React UI, FastAPI backend, Postgres, Neo4j, and graph/detection libraries for full local labs.  
2. **Secure cloud deploy** (`secure-sandbox-deploy`) — Serverless AWS stack: Cognito login, CloudFront, API Gateway, Lambda, private S3, optional WAF/GuardDuty, and one-command deploy/teardown.  
3. **Lab curriculum** (`netraom-cloud-deploy-lab`) — Briefs, option menus, templates, and reflection guides for the Netraom cloud foundation challenge.

The **production-style path** runs entirely in AWS after `deploy.ps1 -Action up`. Your laptop only builds snapshots/UI and runs OpenTofu; users access the app over HTTPS on CloudFront.

---

## 2. Problem Statement

Organizations need to understand **how misconfigurations and trust relationships combine** into real attack paths (e.g. internet-exposed compute → powerful identity → sensitive data). Traditional CSPM lists findings but often does not show **graph context** or **cross-resource toxic combos**.

At the same time, deploying a secure, cost-bounded **proof-of-concept** in a shared sandbox is hard: public S3 buckets, unauthenticated APIs, missing IAM boundaries, and no teardown discipline create risk and surprise bills.

This project addresses:

| Challenge | How this project responds |
|-----------|---------------------------|
| Explain CSPM + trust graph to mentors/judges | Dashboard, Inventory, Findings, graphs, and Learn pipelines with clear synthetic stories |
| Deploy safely in a **sandbox AWS account** | Cognito JWT, private buckets, origin verification, geo/WAF options, least-privilege Lambda, tags, budgets |
| Keep cost and scope controlled | Serverless, no NAT/VMs, destroy helpers, synthetic data only |
| Support **admin vs viewer** demos | Cognito groups; only admins switch cloud datasets (AWS lab vs enterprise) |

---

## 3. Objectives

### Primary objectives

1. **Deploy** a working CSPM Trust Graph UI and read-only API on AWS using **OpenTofu** and `deploy.ps1`.  
2. **Enforce security controls** aligned with the lab playbook (login, JWT, private UI, hardened data bucket, SSO operations, security tests).  
3. **Demonstrate two scales** of synthetic estate: small **AWS lab** (~8 assets) and **enterprise** (~500 assets) switchable by an admin without redeploying infrastructure.  
4. **Visualize trust** on asset and finding pages via snapshot-backed graph neighborhoods in the cloud.  
5. **Document** architecture, operations, and mentor-ready explanations (`explaination_doc.md`, this file).

### Secondary objectives

- Expose **Learn** views in the cloud (raw → normalized JSON, bounded SQL/Cypher teaching).  
- Provide **local Docker** stack for full Postgres/Neo4j labs when needed.  
- Automate **security proof** (`deploy.ps1 -Action test-all`).  
- Support **teardown** and tag verification to leave no billable footprint after the lab.

### Success criteria

- Mentor can log in, see **role admin**, switch fixtures, browse inventory/findings, and view a neighborhood graph on an enterprise asset.  
- Unauthenticated API calls return **401**; direct API Gateway bypass tests fail as designed.  
- `terraform.tfvars` and state remain local/gitignored; no long-lived access keys in git.

---

## 4. Technologies Used

### Cloud (secure sandbox)

| Layer | Technology |
|-------|------------|
| Infrastructure as Code | **OpenTofu** (Terraform-compatible) |
| Identity | **Amazon Cognito** (user pool, groups: `admin`, `viewer`) |
| Edge | **Amazon CloudFront** (HTTPS, security headers, geo restriction, optional WAF) |
| API | **API Gateway HTTP API** + JWT authorizer |
| Compute | **AWS Lambda** (Python 3.12) |
| Storage | **Amazon S3** (UI bucket with OAC, data bucket for snapshots) |
| Security / ops | GuardDuty (optional), CloudWatch, SNS alarms, AWS Budgets, S3 access logs |
| Deploy / CI locally | **PowerShell** (`deploy.ps1`), **AWS CLI** (SSO profile) |

### Application (demo source)

| Layer | Technology |
|-------|------------|
| Frontend | **React**, **TypeScript**, **Vite**, TanStack Query |
| Backend (local) | **FastAPI**, **SQLAlchemy**, **Postgres** |
| Graph (local) | **Neo4j**, in-memory **NetworkX** for detection pipeline |
| Libraries | `netraom-contracts`, `netraom-graph-writer` (vendor packages) |
| Local runtime | **Docker Compose** |
| Tooling | **Python 3.11+**, **Node.js 20+**, **pytest** |

### Data

- Normalized fixtures under `netraom-cspm-graph-demo/fixtures/`  
- Cloud runtime reads pre-built **JSON snapshots** (`aws.json`, `enterprise.json`) uploaded to S3 on deploy  

---

## 5. Project Architecture

### 5.1 Repository layout

```text
deployment_guide/
├── netraom-cspm-graph-demo/     # UI, API, Docker, fixtures, tests
├── secure-sandbox-deploy/       # OpenTofu, Lambda, deploy.ps1, security docs
├── netraom-cloud-deploy-lab/    # Lab brief, drills, templates
├── SYSTEM-DESIGNS.md            # Diagrams and flows
├── explaination_doc.md        # Mentor demo + security narrative
└── PROJECT_DOCUMENTATION.md     # This file
```

### 5.2 Cloud runtime (high level)

```mermaid
flowchart TB
  User[Browser]
  CF[CloudFront]
  S3UI[S3 UI - React]
  COG[Cognito]
  APIGW[API Gateway + JWT]
  LAM[Lambda API]
  S3DATA[S3 snapshots + active_fixture.json]

  User --> CF
  User --> COG
  CF --> S3UI
  CF -->|"/api/*"| APIGW
  APIGW --> LAM
  LAM --> S3DATA
  COG -->|ID token| User
```

### 5.3 Request path (authenticated)

1. User signs in via Cognito (`demo@<owner>.sandbox`).  
2. SPA stores ID token and calls `/api/*` on the **same CloudFront origin** with `Authorization: Bearer …`.  
3. CloudFront strips `/api`, adds **origin verify** header, forwards to API Gateway.  
4. JWT authorizer validates token; Lambda serves JSON from the active snapshot.  
5. **Admin-only** `POST /admin/active-fixture` updates which snapshot is active (`aws` or `enterprise`).

Detailed diagrams: [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md).

### 5.4 Local runtime (optional)

Docker Compose runs API + Postgres + Neo4j + UI for full **Learn** labs (arbitrary SQL/Cypher, live graph writes on `POST /demo/load`). See `netraom-cspm-graph-demo/README.md`.

---

## 6. Installation and Execution Steps

### 6.1 Prerequisites

| Tool | Purpose |
|------|---------|
| OpenTofu | Apply/destroy AWS infrastructure |
| AWS CLI v2 | SSO login, S3 sync, optional debugging |
| Node.js 20+ | Build React UI for cloud |
| Python 3.11+ | Snapshot generation, Learn pack build |
| Git | Clone this repository |

**AWS access:** Netraom sandbox account with SSO profile (e.g. `sandbox-asm`) and permissions boundary ARN from your lab handout.

### 6.2 One-time setup

1. Clone or unzip this project to your machine.  
2. Copy credentials config:

   ```powershell
   cd secure-sandbox-deploy\infra
   copy terraform.tfvars.example terraform.tfvars
   ```

3. Edit `terraform.tfvars`: `owner`, `account_id`, `permissions_boundary_arn`, `demo_user_password`, `budget_email`, `aws_profile`, `region` (e.g. `ap-south-2`).  
4. **Do not commit** `terraform.tfvars` (gitignored).

### 6.3 Every deploy session (cloud)

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
aws sts get-caller-identity

cd C:\Users\nanda\Downloads\deployment_guide-main\secure-sandbox-deploy
.\deploy.ps1 -Action up
```

`deploy.ps1 -Action up` will:

1. Build **aws** and **enterprise** snapshots and `learn_pack.json`  
2. Run **OpenTofu apply** (Lambda, Cognito, CloudFront, S3, …)  
3. Upload data to S3, build UI with Cognito overlay, sync to UI bucket, invalidate CloudFront  
4. Print **site_url** and demo username  

Wait 2–3 minutes, then open the site_url and log in.

**Why `$env:AWS_PROFILE`?** See [explaination_doc.md §12](explaination_doc.md#12-envaws_profile--sandbox-asm--what-it-is-and-when-you-use-it).

### 6.4 Other useful commands

| Goal | Command |
|------|---------|
| Show URL and outputs | `.\deploy.ps1 -Action outputs` |
| Security proof | `.\deploy.ps1 -Action test-all` |
| Snapshots only | `.\deploy.ps1 -Action data-only` |
| Teardown | `.\deploy.ps1 -Action down` then `.\deploy.ps1 -Action verify-tags` |

### 6.5 Local full stack (optional)

```bash
cd netraom-cspm-graph-demo
docker compose up -d --build
# Load data:
curl -X POST http://localhost:8000/demo/load -H "Content-Type: application/json" -d "{\"fixture\":\"enterprise\"}"
# UI: http://localhost:5173
```

---

## 7. Features

**Demo-oriented list:** [secure-sandbox-deploy/docs/FEATURES-ADDED.md](secure-sandbox-deploy/docs/FEATURES-ADDED.md) (navigation, demo script, roles, gaps).

### 7.1 Application features

| Feature | Description |
|---------|-------------|
| **Dashboard** | 10 KPI cards + charts, weekly digest, what-changed card, recent activity; **admin** switches `aws` ↔ `enterprise` (confirm + step-up) |
| **Security Posture** | Score/grade, controls, what-if simulator, posture history, heartbeat, blast radius |
| **Trust Graph** | Full-page interactive graph: zoom, pan, search, neighborhood API |
| **Attack Path Analysis** | Toxic-combo paths, remediation, path visualization |
| **Risk Analytics** | Severity/type distribution and risk concentration charts |
| **Inventory** | Search/filter, detail drawer, CSV export; asset detail + neighborhood |
| **Findings** | CSPM vs toxic-combo; filters; graph/path links; CSV export |
| **Audit Logs** | User + admin security events (cloud DynamoDB) |
| **Settings / Profile** | Account and app preferences; admin actions enforced server-side |
| **Learn** | Raw → normalized pipeline; SQL lab (SELECT-only); Graph lab (templates) |
| **Login gate** | Cognito session required; idle warning; RBAC via `/api/me` |
| **UX** | Navy/cyan theme, light/dark, command palette, explain mode, presenter mode (`?presenter=1`) |

### 7.2 Security features (cloud)

- Cognito login + optional MFA  
- JWT on all API routes (including `/health`)  
- CloudFront **origin secret** (blocks casual direct API Gateway use)  
- Private S3 UI (OAC); hardened data bucket (encryption, BPA, TLS-only)  
- Least-privilege Lambda IAM + sandbox **permissions boundary**  
- Optional **geo restriction** (e.g. India), **WAF**, **GuardDuty**  
- CloudWatch logs, SNS alarms, monthly budget alerts  
- SSO for operators; secret scan in `deploy.ps1 -Action security`  
- Resource tags (`owner`, `expires`, `purpose`) and destroy workflow  

Full checklist: [explaination_doc.md §7](explaination_doc.md) and [SECURITY-FEATURES-GUIDE.md](secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md).

### 7.3 Roles

| Role | Cognito group | Capabilities |
|------|---------------|--------------|
| **Admin** | `admin` | Switch active fixture; all read APIs |
| **Viewer** | `viewer` | Read dashboard, inventory, trust graph, findings, analytics, learn; cannot switch fixture or admin APIs |
| **Anonymous** | — | Login page only; API returns **401** |

Demo user `demo@nandana.sandbox` is in the **admin** group (password in local `terraform.tfvars`).

### 7.4 Cloud vs local feature matrix

| Capability | AWS cloud | Local Docker |
|------------|-----------|--------------|
| Dashboard, posture, trust graph, attack paths, risk | Yes | Yes (stub/similar APIs on `main.py`) |
| Inventory / Findings + CSV | Yes | Yes |
| Asset neighborhood graph | Snapshot-backed | Neo4j-backed |
| Audit logs (full) | DynamoDB | Limited |
| Learn raw/normalized browser | Bundled packs | Live fixtures |
| Full SQL / Cypher labs | Subset (guarded) | Full |

---

## 8. Screenshots

Add images under `docs/screenshots/` (create the folder if needed) and embed them here for your report or submission. Suggested captures:

| # | Suggested filename | What to capture |
|---|-------------------|-----------------|
| 1 | `01-login.png` | CloudFront login page (`LoginGate`) |
| 2 | `02-dashboard-admin.png` | Dashboard KPI grid + charts, **role admin**, active fixture |
| 3 | `03-enterprise-switch.png` | After enterprise switch — KPIs/charts updated |
| 4 | `04-trust-graph.png` | Trust Graph page with selected node |
| 5 | `05-security-posture.png` | Posture score + what-if panel |
| 6 | `06-inventory-drawer.png` | Inventory + asset detail drawer |
| 7 | `07-attack-path.png` | Attack Path Analysis for a toxic combo |
| 8 | `08-findings.png` | Findings (CSPM / toxic-combo) |
| 9 | `09-audit-logs.png` | Audit Logs (admin) |
| 10 | `10-test-all.png` | `.\deploy.ps1 -Action test-all` |
| 11 | `11-security-features.png` | `tofu output security_features` in `infra\` |

**Example markdown after you add files:**

```markdown
![Login](docs/screenshots/01-login.png)
*Figure 1 — Cognito-gated login on CloudFront.*

![Asset graph](docs/screenshots/05-asset-graph.png)
*Figure 5 — Trust-graph neighborhood on an enterprise asset.*
```

If you already have `PROJECT-SUMMARY.html` or `CSPM-Trust-Graph-Project-Summary.pdf` in this repo, you can export figures from there into `docs/screenshots/` for consistency.

---

## 9. Conclusion

This project demonstrates an **end-to-end, security-conscious** deployment of a CSPM Trust Graph experience on AWS: users authenticate with Cognito, consume a single HTTPS origin, and interact with synthetic but realistic **inventory, findings, and graph neighborhoods**. Admins can switch between a compact AWS lab and a large enterprise fixture to show scale without rebuilding infrastructure.

The same codebase supports **deeper learning** locally via Docker (Postgres, Neo4j, full SQL/Cypher), while the **cloud path** optimizes for mentor demos, judge checklists, and sandbox cost limits. Operational practices—SSO, tagged resources, automated security smoke tests, and `deploy.ps1 -Action down`—mirror how production teams ship PoCs responsibly.

### Future enhancements (optional)

- CI/CD pipeline for `deploy.ps1` on merge  
- Additional Cognito viewers via `additional_cognito_users` in tfvars  
- Remote OpenTofu state in S3 + DynamoDB for team collaboration  
- Customer API `/v1` surface (see demo `docs/customer-api-plan.md`)  

### References within this repository

| Document | Purpose |
|----------|---------|
| [explaination_doc.md](explaination_doc.md) | Mentor walkthrough and AWS_PROFILE explanation |
| [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md) | Architecture and sequence diagrams |
| [secure-sandbox-deploy/README-MY-DEPLOYMENT.md](secure-sandbox-deploy/README-MY-DEPLOYMENT.md) | Personal deployment record |
| [netraom-cloud-deploy-lab/01-brief/README.md](netraom-cloud-deploy-lab/01-brief/README.md) | Lab brief |

---

=======
# CSPM Trust Graph — Project Documentation

**Repository:** `deployment_guide` (netraom cloud deploy lab)  
**Author / owner tag:** nandana (sandbox deployment `cspm-nand01`)  
**Last updated:** December 2026  

**Related docs:** [explaination_doc.md](explaination_doc.md) · [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md) · [secure-sandbox-deploy/HOW-TO-RUN.md](secure-sandbox-deploy/HOW-TO-RUN.md)

---

## 1. Project Introduction

This project delivers a **Cloud Security Posture Management (CSPM) Trust Graph** demo: a web application that shows **cloud inventory**, **misconfiguration findings**, and **multi-hop “toxic combination” risks** on a trust graph. Data is **synthetic only** (lab fixtures), suitable for teaching and sandbox proofs—not production customer scanning.

The repository combines:

1. **Application** (`netraom-cspm-graph-demo`) — React UI, FastAPI backend, Postgres, Neo4j, and graph/detection libraries for full local labs.  
2. **Secure cloud deploy** (`secure-sandbox-deploy`) — Serverless AWS stack: Cognito login, CloudFront, API Gateway, Lambda, private S3, optional WAF/GuardDuty, and one-command deploy/teardown.  
3. **Lab curriculum** (`netraom-cloud-deploy-lab`) — Briefs, option menus, templates, and reflection guides for the Netraom cloud foundation challenge.

The **production-style path** runs entirely in AWS after `deploy.ps1 -Action up`. Your laptop only builds snapshots/UI and runs OpenTofu; users access the app over HTTPS on CloudFront.

---

## 2. Problem Statement

Organizations need to understand **how misconfigurations and trust relationships combine** into real attack paths (e.g. internet-exposed compute → powerful identity → sensitive data). Traditional CSPM lists findings but often does not show **graph context** or **cross-resource toxic combos**.

At the same time, deploying a secure, cost-bounded **proof-of-concept** in a shared sandbox is hard: public S3 buckets, unauthenticated APIs, missing IAM boundaries, and no teardown discipline create risk and surprise bills.

This project addresses:

| Challenge | How this project responds |
|-----------|---------------------------|
| Explain CSPM + trust graph to mentors/judges | Dashboard, Inventory, Findings, graphs, and Learn pipelines with clear synthetic stories |
| Deploy safely in a **sandbox AWS account** | Cognito JWT, private buckets, origin verification, geo/WAF options, least-privilege Lambda, tags, budgets |
| Keep cost and scope controlled | Serverless, no NAT/VMs, destroy helpers, synthetic data only |
| Support **admin vs viewer** demos | Cognito groups; only admins switch cloud datasets (AWS lab vs enterprise) |

---

## 3. Objectives

### Primary objectives

1. **Deploy** a working CSPM Trust Graph UI and read-only API on AWS using **OpenTofu** and `deploy.ps1`.  
2. **Enforce security controls** aligned with the lab playbook (login, JWT, private UI, hardened data bucket, SSO operations, security tests).  
3. **Demonstrate two scales** of synthetic estate: small **AWS lab** (~8 assets) and **enterprise** (~500 assets) switchable by an admin without redeploying infrastructure.  
4. **Visualize trust** on asset and finding pages via snapshot-backed graph neighborhoods in the cloud.  
5. **Document** architecture, operations, and mentor-ready explanations (`explaination_doc.md`, this file).

### Secondary objectives

- Expose **Learn** views in the cloud (raw → normalized JSON, bounded SQL/Cypher teaching).  
- Provide **local Docker** stack for full Postgres/Neo4j labs when needed.  
- Automate **security proof** (`deploy.ps1 -Action test-all`).  
- Support **teardown** and tag verification to leave no billable footprint after the lab.

### Success criteria

- Mentor can log in, see **role admin**, switch fixtures, browse inventory/findings, and view a neighborhood graph on an enterprise asset.  
- Unauthenticated API calls return **401**; direct API Gateway bypass tests fail as designed.  
- `terraform.tfvars` and state remain local/gitignored; no long-lived access keys in git.

---

## 4. Technologies Used

### Cloud (secure sandbox)

| Layer | Technology |
|-------|------------|
| Infrastructure as Code | **OpenTofu** (Terraform-compatible) |
| Identity | **Amazon Cognito** (user pool, groups: `admin`, `viewer`) |
| Edge | **Amazon CloudFront** (HTTPS, security headers, geo restriction, optional WAF) |
| API | **API Gateway HTTP API** + JWT authorizer |
| Compute | **AWS Lambda** (Python 3.12) |
| Storage | **Amazon S3** (UI bucket with OAC, data bucket for snapshots) |
| Security / ops | GuardDuty (optional), CloudWatch, SNS alarms, AWS Budgets, S3 access logs |
| Deploy / CI locally | **PowerShell** (`deploy.ps1`), **AWS CLI** (SSO profile) |

### Application (demo source)

| Layer | Technology |
|-------|------------|
| Frontend | **React**, **TypeScript**, **Vite**, TanStack Query |
| Backend (local) | **FastAPI**, **SQLAlchemy**, **Postgres** |
| Graph (local) | **Neo4j**, in-memory **NetworkX** for detection pipeline |
| Libraries | `netraom-contracts`, `netraom-graph-writer` (vendor packages) |
| Local runtime | **Docker Compose** |
| Tooling | **Python 3.11+**, **Node.js 20+**, **pytest** |

### Data

- Normalized fixtures under `netraom-cspm-graph-demo/fixtures/`  
- Cloud runtime reads pre-built **JSON snapshots** (`aws.json`, `enterprise.json`) uploaded to S3 on deploy  

---

## 5. Project Architecture

### 5.1 Repository layout

```text
deployment_guide/
├── netraom-cspm-graph-demo/     # UI, API, Docker, fixtures, tests
├── secure-sandbox-deploy/       # OpenTofu, Lambda, deploy.ps1, security docs
├── netraom-cloud-deploy-lab/    # Lab brief, drills, templates
├── SYSTEM-DESIGNS.md            # Diagrams and flows
├── explaination_doc.md        # Mentor demo + security narrative
└── PROJECT_DOCUMENTATION.md     # This file
```

### 5.2 Cloud runtime (high level)

```mermaid
flowchart TB
  User[Browser]
  CF[CloudFront]
  S3UI[S3 UI - React]
  COG[Cognito]
  APIGW[API Gateway + JWT]
  LAM[Lambda API]
  S3DATA[S3 snapshots + active_fixture.json]

  User --> CF
  User --> COG
  CF --> S3UI
  CF -->|"/api/*"| APIGW
  APIGW --> LAM
  LAM --> S3DATA
  COG -->|ID token| User
```

### 5.3 Request path (authenticated)

1. User signs in via Cognito (`demo@<owner>.sandbox`).  
2. SPA stores ID token and calls `/api/*` on the **same CloudFront origin** with `Authorization: Bearer …`.  
3. CloudFront strips `/api`, adds **origin verify** header, forwards to API Gateway.  
4. JWT authorizer validates token; Lambda serves JSON from the active snapshot.  
5. **Admin-only** `POST /admin/active-fixture` updates which snapshot is active (`aws` or `enterprise`).

Detailed diagrams: [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md).

### 5.4 Local runtime (optional)

Docker Compose runs API + Postgres + Neo4j + UI for full **Learn** labs (arbitrary SQL/Cypher, live graph writes on `POST /demo/load`). See `netraom-cspm-graph-demo/README.md`.

---

## 6. Installation and Execution Steps

### 6.1 Prerequisites

| Tool | Purpose |
|------|---------|
| OpenTofu | Apply/destroy AWS infrastructure |
| AWS CLI v2 | SSO login, S3 sync, optional debugging |
| Node.js 20+ | Build React UI for cloud |
| Python 3.11+ | Snapshot generation, Learn pack build |
| Git | Clone this repository |

**AWS access:** Netraom sandbox account with SSO profile (e.g. `sandbox-asm`) and permissions boundary ARN from your lab handout.

### 6.2 One-time setup

1. Clone or unzip this project to your machine.  
2. Copy credentials config:

   ```powershell
   cd secure-sandbox-deploy\infra
   copy terraform.tfvars.example terraform.tfvars
   ```

3. Edit `terraform.tfvars`: `owner`, `account_id`, `permissions_boundary_arn`, `demo_user_password`, `budget_email`, `aws_profile`, `region` (e.g. `ap-south-2`).  
4. **Do not commit** `terraform.tfvars` (gitignored).

### 6.3 Every deploy session (cloud)

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
aws sts get-caller-identity

cd C:\Users\nanda\Downloads\deployment_guide-main\secure-sandbox-deploy
.\deploy.ps1 -Action up
```

`deploy.ps1 -Action up` will:

1. Build **aws** and **enterprise** snapshots and `learn_pack.json`  
2. Run **OpenTofu apply** (Lambda, Cognito, CloudFront, S3, …)  
3. Upload data to S3, build UI with Cognito overlay, sync to UI bucket, invalidate CloudFront  
4. Print **site_url** and demo username  

Wait 2–3 minutes, then open the site_url and log in.

**Why `$env:AWS_PROFILE`?** See [explaination_doc.md §12](explaination_doc.md#12-envaws_profile--sandbox-asm--what-it-is-and-when-you-use-it).

### 6.4 Other useful commands

| Goal | Command |
|------|---------|
| Show URL and outputs | `.\deploy.ps1 -Action outputs` |
| Security proof | `.\deploy.ps1 -Action test-all` |
| Snapshots only | `.\deploy.ps1 -Action data-only` |
| Teardown | `.\deploy.ps1 -Action down` then `.\deploy.ps1 -Action verify-tags` |

### 6.5 Local full stack (optional)

```bash
cd netraom-cspm-graph-demo
docker compose up -d --build
# Load data:
curl -X POST http://localhost:8000/demo/load -H "Content-Type: application/json" -d "{\"fixture\":\"enterprise\"}"
# UI: http://localhost:5173
```

---

## 7. Features

### 7.1 Application features

| Feature | Description |
|---------|-------------|
| **Dashboard** | KPIs for assets, CSPM findings, toxic combos; **admin** switches `aws` ↔ `enterprise` |
| **Inventory** | Search/filter assets; drill-down to asset detail |
| **Asset detail** | Portal fields, **normalized trust-graph** preview, **neighborhood graph** (cloud: from snapshot) |
| **Findings** | CSPM vs toxic-combo sources; severity filters; path view for combos |
| **Learn** | Raw → normalized pipeline viewer; Postgres/SQL lab (cloud: SELECT on snapshot); Graph/Cypher templates (cloud: template runs) |
| **Login gate** | No app content without Cognito session |

### 7.2 Security features (cloud)

- Cognito login + optional MFA  
- JWT on all API routes (including `/health`)  
- CloudFront **origin secret** (blocks casual direct API Gateway use)  
- Private S3 UI (OAC); hardened data bucket (encryption, BPA, TLS-only)  
- Least-privilege Lambda IAM + sandbox **permissions boundary**  
- Optional **geo restriction** (e.g. India), **WAF**, **GuardDuty**  
- CloudWatch logs, SNS alarms, monthly budget alerts  
- SSO for operators; secret scan in `deploy.ps1 -Action security`  
- Resource tags (`owner`, `expires`, `purpose`) and destroy workflow  

Full checklist: [explaination_doc.md §7](explaination_doc.md) and [SECURITY-FEATURES-GUIDE.md](secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md).

### 7.3 Roles

| Role | Cognito group | Capabilities |
|------|---------------|--------------|
| **Admin** | `admin` | Switch active fixture; all read APIs |
| **Viewer** | `viewer` | Read Dashboard, Inventory, Findings; cannot switch fixture |
| **Anonymous** | — | Login page only; API returns **401** |

Demo user `demo@nandana.sandbox` is in the **admin** group (password in local `terraform.tfvars`).

### 7.4 Cloud vs local feature matrix

| Capability | AWS cloud | Local Docker |
|------------|-----------|--------------|
| Dashboard / Inventory / Findings | Yes | Yes |
| Asset neighborhood graph | Snapshot-backed | Neo4j-backed |
| Learn raw/normalized browser | Bundled packs | Live fixtures |
| Full SQL / Cypher labs | Subset | Full |

---

## 8. Screenshots

Add images under `docs/screenshots/` (create the folder if needed) and embed them here for your report or submission. Suggested captures:

| # | Suggested filename | What to capture |
|---|-------------------|-----------------|
| 1 | `01-login.png` | CloudFront login page (`LoginGate`) |
| 2 | `02-dashboard-admin.png` | Dashboard showing **role admin**, active fixture, KPI cards |
| 3 | `03-enterprise-switch.png` | After **Use enterprise (~500 assets)** — updated totals |
| 4 | `04-inventory.png` | Inventory list with filters |
| 5 | `05-asset-graph.png` | Asset detail: normalized panel + **neighborhood graph** |
| 6 | `06-findings.png` | Findings list (CSPM / toxic-combo) |
| 7 | `07-learn-inventory.png` | Learn → Raw → normalized with JSON visible |
| 8 | `08-test-all.png` | Terminal output of `.\deploy.ps1 -Action test-all` (401 proofs) |
| 9 | `09-security-features.png` | `tofu output security_features` in `infra\` |

**Example markdown after you add files:**

```markdown
![Login](docs/screenshots/01-login.png)
*Figure 1 — Cognito-gated login on CloudFront.*

![Asset graph](docs/screenshots/05-asset-graph.png)
*Figure 5 — Trust-graph neighborhood on an enterprise asset.*
```

If you already have `PROJECT-SUMMARY.html` or `CSPM-Trust-Graph-Project-Summary.pdf` in this repo, you can export figures from there into `docs/screenshots/` for consistency.

---

## 9. Conclusion

This project demonstrates an **end-to-end, security-conscious** deployment of a CSPM Trust Graph experience on AWS: users authenticate with Cognito, consume a single HTTPS origin, and interact with synthetic but realistic **inventory, findings, and graph neighborhoods**. Admins can switch between a compact AWS lab and a large enterprise fixture to show scale without rebuilding infrastructure.

The same codebase supports **deeper learning** locally via Docker (Postgres, Neo4j, full SQL/Cypher), while the **cloud path** optimizes for mentor demos, judge checklists, and sandbox cost limits. Operational practices—SSO, tagged resources, automated security smoke tests, and `deploy.ps1 -Action down`—mirror how production teams ship PoCs responsibly.

### Future enhancements (optional)

- CI/CD pipeline for `deploy.ps1` on merge  
- Additional Cognito viewers via `additional_cognito_users` in tfvars  
- Remote OpenTofu state in S3 + DynamoDB for team collaboration  
- Customer API `/v1` surface (see demo `docs/customer-api-plan.md`)  

### References within this repository

| Document | Purpose |
|----------|---------|
| [explaination_doc.md](explaination_doc.md) | Mentor walkthrough and AWS_PROFILE explanation |
| [SYSTEM-DESIGNS.md](SYSTEM-DESIGNS.md) | Architecture and sequence diagrams |
| [secure-sandbox-deploy/README-MY-DEPLOYMENT.md](secure-sandbox-deploy/README-MY-DEPLOYMENT.md) | Personal deployment record |
| [netraom-cloud-deploy-lab/01-brief/README.md](netraom-cloud-deploy-lab/01-brief/README.md) | Lab brief |

---

>>>>>>> decbcd01a9815b2f7b4888cbeea8fdf6250bff24
*Document version: 1.0 — CSPM Trust Graph, Netraom cloud deploy lab.*