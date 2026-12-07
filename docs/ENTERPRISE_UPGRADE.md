# Enterprise upgrade — implementation map

**Presentation / demo script:** [secure-sandbox-deploy/docs/FEATURES-ADDED.md](../secure-sandbox-deploy/docs/FEATURES-ADDED.md)

This document maps your **Complete Feature Requirements** to what exists in the repo after the incremental upgrade (no greenfield rewrite).

## Implemented in UI (API-backed)

| Requirement area | Status | Where |
|------------------|--------|--------|
| Modern nav (12 items) | Live | `AppShell.tsx`, routes in `App.tsx` |
| Dark navy + cyan theme | Live | `index.css` |
| Dashboard KPIs (10 metrics) | Live | `EnterpriseKpiSection.tsx` |
| Dashboard charts / analytics | Live | `DashboardChartsRow.tsx` |
| Security posture page | Live | `SecurityDashboardPage.tsx` + what-if APIs |
| Trust Graph explorer | Live | `TrustGraphPage.tsx`, `GraphCanvas.tsx` |
| Attack Path Analysis | Live | `AttackPathPage.tsx` (toxic-combo + paths) |
| Risk Analytics | Live | `RiskAnalyticsPage.tsx` |
| Asset inventory + drawer | Live | `AssetsPage.tsx`, `AssetDetailDrawer.tsx` |
| Findings + graph integration | Live | `FindingsPage.tsx` |
| CSV export (findings/assets page) | Live | `csvExport.ts` |
| Audit logs | Live (cloud) | `AuditLogsPage.tsx` |
| Settings / Profile | Live | `SettingsPage.tsx`, `ProfilePage.tsx` |
| RBAC display | Live | `useMe`, cloud `/me`; backend enforces admin |
| Learn / SQL / Graph labs | Existing | `learn/*` pages |

## Backend (unchanged architecture + prior features)

- Cognito JWT, CSRF, RBAC, fixture switch, security simulate, posture history, etc.
- Local `GET /me` for dev parity.

## Not fully implemented (honest gaps)

| Item | Why |
|------|-----|
| Dedicated Monaco SQL/Cypher editors | Still template + textarea labs; upgrade path: CodeMirror/Monaco |
| Finding status Resolved persisted for viewers | Triage API exists (admin); UI triage controls not on every finding row |
| Full mobile bottom nav | Responsive sidebar only |
| Verified exploitability labels | Copy clarifies connectivity ≠ exploit |
| Email SES weekly digest | Digest API + Dashboard card only |
| Separate Settings admin vs viewer split | Same settings page; destructive actions blocked on API |
| Graph export PNG/SVG | Not wired |
| Historical activity without events | Activity lists empty until sign-in generates audit data |

## Deploy

```powershell
cd secure-sandbox-deploy
.\deploy.ps1 -Action up
.\deploy.ps1 -Action test-all
```

## Tests run (dev)

- `npx vite build` — pass
- `pytest` in `secure-sandbox-deploy/tests` — pass (20 tests)