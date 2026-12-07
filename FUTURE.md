# CSPM Trust Graph — Features, Workflow & How the Website Works

This document describes what was built and improved in this repository, how users and systems interact with the site, and how it behaves in **local development** vs **AWS (production) deployment**.

---

## 1. What this website is

**CSPM Trust Graph** is a cloud security posture demo that shows:

- **Inventory** of synthetic cloud assets  
- **Findings** (misconfigurations and “toxic combination” attack paths)  
- **Trust graphs** (visual paths between resources)  
- **Security operations** (posture score, audit events, controls checklist)  
- **Learn labs** (SQL/Cypher teaching views on cloud snapshots)

Data is **synthetic only** — suitable for labs and demos, not live customer scanning.

---

## 2. Features added (summary)

### Authentication & sessions (cloud)

| Feature | Description |
|---------|-------------|
| **Cognito login gate** | No dashboard/API data without signing in. |
| **JWT on every API call** | API Gateway validates Cognito ID token before Lambda runs. |
| **Admin vs viewer (RBAC)** | Admins can switch `aws` / `enterprise` fixture; viewers read-only. |
| **Login lockout (client)** | 5 failed attempts → 15-minute lockout in the browser. |
| **Token refresh** | Refresh token used before ID token expires. |
| **Global sign-out** | Cognito `GlobalSignOut` + clear local session. |
| **Optional MFA** | TOTP MFA enabled at pool level (user enrolls in Cognito). |
| **Session / CSRF rotation** | New tokens on login; new CSRF token from `GET /security/csrf`. |

### Security (backend & infrastructure)

| Feature | Description |
|---------|-------------|
| **CloudFront origin secret** | Direct API Gateway URL blocked without edge header. |
| **Private S3 + OAC** | UI and data not publicly listable; only CloudFront/Lambda access. |
| **Security headers** | CSP, HSTS, X-Frame-Options, nosniff, Permissions-Policy on UI. |
| **CSRF on writes** | `X-CSRF-Token` required on POST/PUT/PATCH/DELETE API calls. |
| **Input sanitization** | Query params reject HTML/script injection patterns. |
| **Per-user API velocity** | >120 requests/minute → `suspicious_request` audit event. |
| **DynamoDB audit log** | Sign-ins, fixture switches, CSRF failures, origin blocks (TTL 90 days). |
| **CloudWatch metrics** | API 4xx/5xx, WAF blocked (when enabled), Lambda invocations on Security page. |
| **WAF / geo (optional)** | Configured via `terraform.tfvars`. |
| **Secret scanning** | `scan_secrets.py` in `deploy.ps1 -Action security`. |
| **Dependency audits** | `npm audit` + `pip-audit` in security deploy step. |

### Application & UI (enterprise upgrade — Dec 2026)

Full **demo feature list:** [secure-sandbox-deploy/docs/FEATURES-ADDED.md](secure-sandbox-deploy/docs/FEATURES-ADDED.md)

| Feature | Description |
|---------|-------------|
| **12-area navigation** | Dashboard, inventory, trust graph, findings, attack paths, risk, security posture, learn/SQL/graph labs, audit, settings, profile. |
| **Dashboard** | 10 KPI cards, Recharts row, weekly digest, what-changed, recent activity; admin fixture switch + step-up. |
| **Trust Graph page** | Dedicated explorer: zoom, pan, search, neighborhood API, legends. |
| **Attack Path Analysis** | Toxic-combo selection, path graph, remediation copy. |
| **Risk Analytics** | Facet-driven charts and drill-downs. |
| **Security Posture** | Score ring, controls, what-if (`/security/simulate`), time machine, heartbeat, blast radius. |
| **Inventory** | Drawer detail, CSV export, link to trust graph. |
| **Audit Logs** | DynamoDB events (admin full log). |
| **UX** | Navy/cyan theme, dark/light, command palette, explain mode, presenter mode, error boundary on cloud build. |
| **Learn (cloud)** | Snapshot-backed SQL (SELECT-only) and graph templates. |
| **Idle session warning** | Extend session before auto sign-out (cloud overlay). |

### Bug fixes included

| Issue | Fix |
|-------|-----|
| `internal error` switching AWS lab | Typo `sap` → `snap` in Lambda handler. |
| Merge conflicts in `handler.py` | Resolved; learn routes and graph neighborhood restored. |
| Admin group `[admin]` parsing | Robust `cognito:groups` parsing in Lambda. |
| Lambda self-reference in Terraform | `LAMBDA_FUNCTION_NAME` uses `${local.prefix}-api`. |
| Blank screen after Cognito login | `WeeklyDigestCard` rendered before query data existed; loading guard + `AppErrorBoundary`. |

---

## 3. Repository layout (workflow for developers)

```text
deployment_guide-main/
├── netraom-cspm-graph-demo/     # React UI source, FastAPI (local), fixtures, Docker
├── secure-sandbox-deploy/       # OpenTofu, Lambda API, Cognito overlay, deploy.ps1
├── netraom-cloud-deploy-lab/    # Lab curriculum (optional reading)
├── FUTURE.md                    # This file
├── PROJECT_DOCUMENTATION.md     # Full project docs
├── docs/ENTERPRISE_UPGRADE.md   # Requirements ↔ implementation map
└── secure-sandbox-deploy/docs/
    ├── FEATURES-ADDED.md        # Demo presentation feature guide
    ├── SECURITY-COMPLIANCE.md
    └── SECURITY-FEATURES-GUIDE.md
```

**Typical developer workflow**

1. Edit UI in `netraom-cspm-graph-demo/ui` or Lambda in `secure-sandbox-deploy/lambda/api`.  
2. Test locally (optional): Docker Compose or `npm run dev` + local API.  
3. Deploy cloud: `.\deploy.ps1 -Action up` from `secure-sandbox-deploy`.  
4. Verify: `.\deploy.ps1 -Action test-all`.

---

## 4. How the website works (cloud — main path)

### 4.1 High-level architecture

```text
User browser
    │
    ▼ HTTPS
Amazon CloudFront  ──► S3 (React UI, private)
    │
    ├── /           → static index.html + assets
    │
    └── /api/*      → strip /api prefix → API Gateway (HTTP API)
                              │
                              ▼ JWT authorizer (Cognito)
                         Lambda (Python API)
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
         S3 snapshots   DynamoDB events   CloudWatch (metrics)
```

**Identity:** Amazon Cognito user pool (username/password; passwords hashed by AWS, never stored in our code).

### 4.2 User journey (step by step)

1. **Open site URL** (from `deploy.ps1` output or `tofu output site_url`).  
2. **Login page** (`LoginGate` in UI overlay) — no app shell until authenticated.  
3. **Cognito sign-in** — browser calls Cognito `InitiateAuth` directly (HTTPS).  
4. **CSRF token** — `GET /api/security/csrf` with Bearer JWT; stored in `sessionStorage`.  
5. **Audit sign-in** — `POST /api/security/session-established` (with CSRF header).  
6. **App loads** — Full enterprise shell (dashboard KPIs/charts, trust graph, attack paths, risk, security posture, inventory, findings, audit, learn labs on snapshots).

**Every API request**

- Header: `Authorization: Bearer <Cognito ID token>`  
- On writes: `X-CSRF-Token: <token from /security/csrf>`  
- CloudFront adds origin verification header; Lambda rejects bypass attempts.

### 4.3 Main pages — what they do

| Page | Behavior |
|------|----------|
| **Dashboard** | Shows counts from active snapshot; **admin** buttons switch `aws` vs `enterprise` via `POST /admin/active-fixture`. |
| **Inventory** | Paginated assets from snapshot; filters by cloud, exposure, type. |
| **Findings** | CSPM vs toxic-combo tabs; selecting a row loads **attack path** via `GET /findings/{fp}/path` (graph nodes + edges). |
| **Security** | Posture score from findings; controls checklist; charts; admin sees full audit log; all users see **your activity** + API usage/minute. |
| **Learn** | Inventory pipeline, Postgres/SQL lab, Graph/Cypher lab — cloud uses `learn_pack.json` + active snapshot (no Neo4j required in AWS). |

### 4.4 Roles

| Role | Cognito group | Can do |
|------|---------------|--------|
| **Admin** | `admin` | Everything + switch fixture + view full security event log. |
| **Viewer** | `viewer` | Read inventory/findings/security overview; cannot switch fixture. |

### 4.5 Data flow for fixtures

1. Build time / deploy: `generate_snapshot.py` builds `aws.json` and `enterprise.json` → uploaded to S3.  
2. Runtime: Lambda reads `api/active_fixture.json` to know which snapshot is active.  
3. Admin switches fixture → writes new active fixture key → clears Lambda snapshot cache → UI refetches queries.

---

## 5. How the website works (local — optional)

For development **without AWS**:

```powershell
cd netraom-cspm-graph-demo
docker compose up -d --build
```

| Service | URL |
|---------|-----|
| UI | http://localhost:5173 |
| API | http://localhost:8000 |

1. **No Cognito** — UI talks to API directly.  
2. **Postgres + Neo4j** — full graph writes on `POST /demo/load`.  
3. **Load data** — Dashboard buttons or `POST /demo/load` with fixture `aws` / `enterprise` / `both`.  
4. **Security APIs** — stubs return findings-based posture; CSRF not enforced locally.

Local is for **deep labs**; the **judges/production-style** path is **cloud deploy**.

---

## 6. Deploy & destroy workflow (operators)

### Deploy (update site)

```powershell
aws sso login --profile sandbox-asm
$env:AWS_PROFILE = "sandbox-asm"
cd secure-sandbox-deploy
.\deploy.ps1 -Action up
```

Waits 2–3 minutes for CloudFront, then open `site_url`, sign in, test Dashboard + Security + Findings.

### Destroy

```powershell
.\deploy.ps1 -Action down
```

### Security proof

```powershell
.\deploy.ps1 -Action test-all
```

---

## 7. Environment & secrets (do not commit)

| Item | Where |
|------|--------|
| Demo password, account, boundary ARN | `secure-sandbox-deploy/infra/terraform.tfvars` (gitignored) |
| Lambda secrets | Injected by OpenTofu (`ORIGIN_VERIFY_SECRET`, `CSRF_HMAC_SECRET`, etc.) |
| Cognito IDs at UI build | Baked into UI at deploy from `tofu output` |

Copy from `terraform.tfvars.example` only — never commit real passwords.

---

## 8. Optional future enhancements (not required for current demo)

These are natural next steps if you extend the project later:

- **HttpOnly cookie sessions** via a small BFF/login Lambda instead of `sessionStorage` JWT.  
- **Cognito Hosted UI** for password reset self-service.  
- **Require MFA** for `admin` group via Cognito policy.  
- **GitHub Dependabot** on the repo for automated dependency PRs.  
- **Separate staging** environment with second OpenTofu workspace.  
- **Real connector** to a read-only cloud account (out of scope for synthetic lab).

---

## 9. Quick reference — key API routes (authenticated)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/me` | Username, groups, role |
| GET | `/assets`, `/findings` | Paginated snapshot data |
| GET | `/findings/{fp}/path` | Attack-path graph |
| POST | `/admin/active-fixture` | Admin: switch aws/enterprise |
| GET | `/security/overview` | Posture, KPIs, metrics |
| GET | `/security/controls` | Hardening checklist status |
| GET | `/security/csrf` | CSRF token for writes |
| POST | `/security/session-established` | Record successful login |
| GET | `/security/my-activity` | Your audit events |
| GET | `/security/usage` | API calls this minute |
| POST | `/learn/sql`, `/learn/cypher` | Teaching labs |

---

## 10. NEW_FEATURES.md + Security page redesign

See **[NEW_FEATURES.md](NEW_FEATURES.md)** and **[docs/security-page-redesign.txt](docs/security-page-redesign.txt)**. Implemented on the **Security** tab:

- Two-column layout (posture / what-if / time machine | controls / heartbeat / blast radius)
- Server-side **`POST /security/simulate`** what-if scoring
- **Live / Partial / Planned** badges on controls + evidence locker click
- Posture **time machine**, **control heartbeat**, **identity blast radius**
- **Explain terms** toggle, **presenter mode** (`?presenter=1`), **weekly digest** on Dashboard

---

## 11. FUTURE_FINAL.md integration (implemented in repo)

The master upgrade catalog lives in **[FUTURE_FINAL.md](FUTURE_FINAL.md)**. These items are **implemented** in this codebase (additive — existing deploy paths unchanged):

| IDs | Feature |
|-----|---------|
| I3, U28, U38 | Step-up auth + typed confirm for admin fixture switch |
| I14 | `authz_matrix.py` route policy table + tests |
| D1 | Honeytoken decoys (`honeypot.py`) + audit events |
| D6, U26 | `GET /security/control-health` + UI panel |
| D3 (partial) | `GET /security/alerts` alert center (admin) |
| H10 | `X-Request-Id` + structured errors with `request_id` |
| H6 | `public/.well-known/security.txt` in UI build |
| T1–T3 | Expanded pytest suite, `THREAT-MODEL.md`, `PENTEST-CHECKLIST.md` |
| S2, S5 | GitHub Actions CI + Dependabot config |
| U1, U2, U3 | Command palette, shortcuts, breadcrumbs |
| U7 | “What changed since your last visit” dashboard card |
| U10 | Posture score breakdown (API + UI) |
| U13 (partial) | Finding triage API (S3-backed, admin POST) |
| U21 (partial) | Controls framework filters + mapping tags |
| U34, U35 | Light/dark theme toggle + reduced-motion CSS |

**Not yet implemented** (still planned in FUTURE_FINAL): HttpOnly BFF (I8), passkeys (I1), full MFA enforcement (I2), WAF/GuardDuty/Security Hub tiers (D7–D9), AI explanations (M1), and remaining graph/learn UX items. Enable paid AWS features only via `terraform.tfvars` when you are ready.

---

## 12. Related documentation

- [NEW_FEATURES.md](NEW_FEATURES.md) — what-if, heartbeat, blast radius, explain mode  
- [FUTURE_FINAL.md](FUTURE_FINAL.md) — full upgrade plan and phases  
- [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md) — full project introduction  
- [secure-sandbox-deploy/HOW-TO-RUN.md](secure-sandbox-deploy/HOW-TO-RUN.md) — deploy steps  
- [secure-sandbox-deploy/docs/SECURITY-COMPLIANCE.md](secure-sandbox-deploy/docs/SECURITY-COMPLIANCE.md) — security checklist  
- [secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md](secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md) — how to verify each control  

---

*Last updated: December 2026 — includes FUTURE_FINAL Phase 1 slices, dynamic security posture, and CI/regression tests.*