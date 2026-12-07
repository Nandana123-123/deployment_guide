# CSPM Trust Graph — feature guide (demo)

**Product:** Cloud Security Posture Management (CSPM) **Trust Graph** — synthetic lab data on AWS, enterprise-style UI.  
**Audience:** Demo judges, interviewers, and teammates.  
**Data:** All inventory, findings, and graph edges come from **API snapshots** (not invented in the browser).

---

## 1. What to say in 30 seconds

> We built a Cognito-gated CSPM platform that maps cloud assets and relationships, surfaces misconfigurations and **toxic combinations**, scores security posture, and lets analysts explore **trust graphs** and **attack paths** — with strict **admin vs viewer** RBAC and defense-in-depth on AWS.

---

## 2. Navigation (12 areas)

| # | Menu item | Route | What it does |
|---|-----------|-------|----------------|
| 1 | **Dashboard** | `/` | KPIs, charts, weekly digest, fixture switch (**admin**), link to posture |
| 2 | **Asset Inventory** | `/assets` | Search/filter assets; row opens detail drawer; CSV export |
| 3 | **Trust Graph** | `/trust-graph` | Interactive graph (zoom, pan, select, neighborhood) |
| 4 | **Security Findings** | `/findings` | CSPM + toxic-combo findings; filters; path to graph |
| 5 | **Attack Path Analysis** | `/attack-paths` | Combo paths, remediation text, path visualization |
| 6 | **Risk Analytics** | `/risk` | Risk distribution and concentration charts |
| 7 | **Security Posture** | `/security` | Score ring, area breakdown, **what-if** simulator, time machine, controls |
| 8 | **Learn** | `/learn` | Raw vs normalized pipeline overview |
| 9 | **SQL Lab** | `/learn/postgres` | Safe SELECT-only queries on snapshot data |
| 10 | **Graph Lab** | `/learn/graph` | Template graph queries (no open Cypher in cloud) |
| 11 | **Audit Logs** | `/audit` | Sign-in and security events (admin: full log) |
| 12 | **Settings / User Profile** | `/settings`, `/profile` | Account context; admin-only ops enforced on API |

**UX extras:** Command palette (**Ctrl/Cmd+K**), breadcrumbs, light/dark theme, **Explain terms** toggle, optional **presenter mode** (`?presenter=1&step=0`).

---

## 3. Core product features (demo depth)

### 3.1 Security dashboard

- **10 KPI cards** — assets, findings by severity, toxic combos, graph node/edge counts, posture score (from live APIs).
- **Charts** — severity pie, assets by type, 7-day posture trend, top rules, risky assets.
- **Weekly digest card** — score delta and quick-win hints (`GET /security/digest`).
- **What changed** — compares finding counts since last visit (localStorage; per fixture).
- **Recent activity** — your events + admin security feed.
- **Dataset switch (admin only)** — **AWS lab** (small) vs **Enterprise** (~500 assets); confirm text + **step-up** re-auth for POST.

### 3.2 Security posture score

- **0–100 score** and letter grade from real finding severities and asset counts (`security_audit.py`).
- **Security Posture** page: ring, control list (Live/Partial/Planned), **what-if** fixes (`POST /security/simulate`), posture **time machine**, control **heartbeat**, identity **blast radius**, area breakdown.

### 3.3 Asset inventory

- Pagination, facets (cloud, type, region, exposure).
- **Detail drawer** — overview, findings, neighborhood snippet, link to Trust Graph.
- **Asset detail page** — normalized trust-graph preview, raw highlights.
- **Export CSV** — current result page.

### 3.4 Trust graph (flagship)

- Nodes = resources; edges = relationships from snapshot.
- Search, filters, legends, counts, reset view.
- Node select → details; **neighborhood** expansion via API.
- Finding → graph highlights (from findings flow).

### 3.5 Toxic combinations & attack paths

- **Toxic combos** in findings (`source=toxic-combo`).
- **Attack Path Analysis** — pick a combo, see path nodes/edges, findings on path, remediation guidance.
- Copy distinguishes **graph connectivity** from proven exploitability.

### 3.6 Findings

- CSPM misconfigs vs toxic combinations.
- Severity / source filters, detail panels, remediation hints.
- CSV export (current page).
- Triage API exists for admins (`/findings/triage`); full per-row triage UI is partial.

### 3.7 Risk analytics

- Distribution by severity and resource type.
- Drill-down style charts (tooltips, filters) from API facets.

### 3.8 Learn & labs

- **Inventory pipeline** — side-by-side raw vs normalized JSON.
- **SQL lab** — guarded SELECT only (matches Lambda rules).
- **Graph lab** — predefined safe templates on cloud.

### 3.9 Audit & compliance narrative

- **Audit logs** — DynamoDB-backed events on cloud (logins, fixture switch, denials, honeytoken hits).
- **Request IDs** and structured errors on API.
- Docs: `RUNBOOK.md`, `THREAT-MODEL.md`, `SECURITY-FEATURES-GUIDE.md`, `ENTERPRISE_UPGRADE.md`.

---

## 4. Authentication & roles

| Role | Cognito group | UI | API |
|------|---------------|----|-----|
| **Admin** | `admin` | Full nav; switch datasets; audit (full) | POST fixture, admin routes, step-up for sensitive POSTs |
| **Viewer** | `viewer` | Dashboard, inventory, graph, findings, learn | Read APIs; **403** on fixture switch / admin writes |
| **Anonymous** | — | Login only | **401** on `/api/*` |

- **Login gate** — no dashboard until Cognito **USER_PASSWORD_AUTH** succeeds.
- **JWT** on every API call; **CSRF** token on writes.
- **Session idle** warning; token refresh in background.
- Cloud UI built with `ui-overlay` (LoginGate, StepUpDialog, patched `api.ts`).

Assign groups:

```powershell
.\scripts\assign-cognito-group.ps1 -Username "demo@example.sandbox" -Group admin
.\scripts\assign-cognito-group.ps1 -Username "viewer@example.sandbox" -Group viewer
```

Sign out and in after group changes.

---

## 5. Datasets (fixtures)

| ID | Purpose | Scale (typical) |
|----|---------|-----------------|
| `aws` | Small AWS toxic-lab story (SSH, exposure, combos) | ~8 assets |
| `enterprise` | Generated estate for performance demo | ~500 assets, hundreds of findings |

- Active fixture stored in S3 (`active_fixture.json`); all KPIs and graphs follow it.
- Viewers read whichever fixture admin activated.
- Build/upload snapshots: `.\deploy.ps1 -Action snapshot` or `data-only`.

---

## 6. Suggested demo script (10–12 minutes)

1. **Login** — show Cognito gate; header shows user + **role**.
2. **Dashboard** — KPIs and charts; mention **API-backed** numbers.
3. **Admin:** switch **enterprise** → confirm name → **step-up** password → watch KPIs/charts update.
4. **Trust Graph** — pick internet-exposed node; show neighbors.
5. **Findings** — open a **toxic combo** → **Attack Path** or graph link.
6. **Security Posture** — score, run **what-if** (toggle a fix), show projected score.
7. **Risk Analytics** — one chart drill-down.
8. **Audit Logs** (admin) — recent `session_established` / `fixture_switch`.
9. **Learn** — quick raw vs normalized.
10. Optional: `?presenter=1` for scripted steps (`presenterSteps.json`).

---

## 7. Cloud security (infrastructure)

Not UI features, but strong demo closers:

- CloudFront + private S3 (OAC), HTTPS only.
- API Gateway **JWT authorizer** + Lambda **RBAC** matrix.
- **Origin secret** header — blocks casual direct API Gateway browsing.
- Private data bucket, encryption, least-privilege IAM.
- Optional: geo restriction, WAF, GuardDuty (`tofu output security_features`).
- Automated checks: `.\deploy.ps1 -Action test-all` (401, viewer 403, pytest pack).

---

## 8. Honest gaps (do not claim on stage)

| Item | Status |
|------|--------|
| Monaco/CodeMirror editors in labs | Textarea + templates |
| Finding triage dropdown on every row | API + partial UI |
| Graph PNG/SVG export | Not shipped |
| Email digest via SES | In-app card only |
| Mobile bottom tab bar | Responsive sidebar only |
| “Exploitable” attack path | We show **risk paths** from data, not pentest proof |

---

## 9. Deploy & verify before presenting

```powershell
cd secure-sandbox-deploy
.\deploy.ps1 -Action up
.\deploy.ps1 -Action test-all
```

Open `tofu output site_url` from `infra\`. Hard-refresh (**Ctrl+Shift+R**) after deploy.

---

## 10. Related docs

| Doc | Use |
|-----|-----|
| [ENTERPRISE_UPGRADE.md](../../docs/ENTERPRISE_UPGRADE.md) | Requirements vs implementation map |
| [RUNBOOK.md](./RUNBOOK.md) | Operations |
| [SECURITY-FEATURES-GUIDE.md](../SECURITY-FEATURES-GUIDE.md) | Verify each control |
| [PROJECT_DOCUMENTATION.md](../../PROJECT_DOCUMENTATION.md) | Full project write-up |

---

*Last updated for enterprise UI upgrade, posture/what-if stack, trust graph pages, blank-page fix (WeeklyDigestCard), and error boundary on cloud build.*