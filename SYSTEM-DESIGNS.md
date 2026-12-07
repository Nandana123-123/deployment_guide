# System design — secure sandbox CSPM deploy

Architecture for the **netraom cloud deploy lab**: OpenTofu on AWS, Cognito auth (with **admin / viewer** groups), CloudFront + S3 UI, API Gateway + Lambda, **multi-fixture** synthetic CSPM data in S3. Production runs in AWS; your machine only runs `deploy.ps1`.

Related docs: [explaination_doc.md](explaination_doc.md) (mentor demo), [secure-sandbox-deploy/README.md](secure-sandbox-deploy/README.md), [secure-sandbox-deploy/HOW-TO-RUN.md](secure-sandbox-deploy/HOW-TO-RUN.md), [secure-sandbox-deploy/SECURITY.md](secure-sandbox-deploy/SECURITY.md).

---

## 1. High-level context

```mermaid
flowchart TB
  subgraph dev["Your machine (deploy only)"]
    PS[deploy.ps1]
    SNAP[build-all-snapshots.ps1]
    UI[React build + Cognito overlay]
    TOFU[OpenTofu apply/destroy]
  end

  subgraph aws["AWS ap-south-2 (ASM sandbox)"]
    CF[CloudFront]
    subgraph app["Runtime app"]
      COG[Cognito User Pool + admin/viewer groups]
      APIGW[HTTP API + JWT authorizer]
      LAM[Lambda Python API]
      S3UI[S3 UI bucket]
      S3DATA[S3 data bucket snapshots + active_fixture]
    end
    subgraph optional["Optional"]
      WAF[WAF on CloudFront]
      GD[GuardDuty]
    end
    OBS[CloudWatch + SNS alarms + Budget]
  end

  USER[Browser / Mentor]

  PS --> SNAP --> S3DATA
  PS --> TOFU --> app
  PS --> UI --> S3UI
  USER --> CF
  USER --> COG
  CF --> S3UI
  CF --> APIGW --> LAM --> S3DATA
  CF -.-> WAF
  TOFU -.-> GD
  app --> OBS
```

**Summary:** Serverless runtime (no VMs). **aws** + **enterprise** snapshots, manifest, and active fixture are built locally and uploaded via `deploy.ps1 -Action up`.

---

## 2. Runtime architecture (detail)

```mermaid
flowchart LR
  subgraph internet["Internet"]
    B[Browser SPA]
  end

  subgraph edge["CloudFront distribution"]
    GEO[Geo whitelist e.g. IN]
    HDR[Security headers CSP HSTS]
    FN[Function strip /api prefix]
    SECHDR[X-Origin-Verify to API origin]
  end

  subgraph auth["Amazon Cognito"]
    POOL[User Pool]
    CLIENT[SPA app client]
    GADM[admin group]
    GVIEW[viewer group]
  end

  subgraph api_path["API path"]
    GW[API Gateway HTTP API]
    JWT[JWT authorizer Cognito issuer + audience]
    LA[Lambda api read + fixture switch]
  end

  subgraph storage["S3 private"]
    UIB[UI bucket OAC only]
    DATB[data bucket snapshots manifest active_fixture]
  end

  B -->|HTTPS site URL| edge
  edge -->|default /*| UIB
  edge -->|/api/* + Authorization| GW
  B -->|login tokens| POOL
  POOL --> CLIENT
  POOL --> GADM
  POOL --> GVIEW
  CLIENT --> B
  FN --> GW
  SECHDR --> GW
  JWT --> GW
  GW --> LA
  LA -->|GetObject api/snapshots/*.json| DATB
  LA -->|PutObject api/active_fixture.json admin only| DATB
```

| Component | Role |
|-----------|------|
| **CloudFront** | Single HTTPS entry: static UI + `/api/*` proxied to API Gateway |
| **S3 UI** | Built React app; no public access — only CloudFront OAC |
| **Cognito** | Login; SPA gets JWT with optional `cognito:groups`; **admin** vs **viewer** |
| **API Gateway** | JWT required on `/{proxy+}` and `/health` |
| **Lambda** | Serves assets/findings from selected fixture snapshot; **admin** can set active fixture; origin secret on API |
| **S3 data** | `api/snapshots/aws.json`, `enterprise.json`, `manifest.json`, `active_fixture.json` (fixtures, not a live account scan) |

---

## 3. Data and RBAC model

### 3a. Fixture layout (S3)

```text
api/
  snapshots/
    aws.json              # small lab fixture
    enterprise.json       # ~500 asset fixture
  manifest.json           # fixture list + metadata for UI
  active_fixture.json     # {"fixture_id": "aws"|"enterprise"}
```

| Action | Who | Mechanism |
|--------|-----|-----------|
| Read inventory/findings | Any authenticated user | `GET /assets`, `/findings`, … uses active fixture or `?fixture=` |
| List fixtures | Authenticated | `GET /fixtures` |
| See role / groups | Authenticated | `GET /me` |
| Switch active fixture | **admin** only | `POST /admin/active-fixture` → writes `active_fixture.json` (IAM allows only this key) |
| Viewer switch attempt | **viewer** | Lambda returns **403** `admin required` |

Dashboard overlay (`ui-overlay/src/pages/DashboardPage.tsx`) disables fixture buttons when `role !== admin`.

### 3b. Cognito groups

```mermaid
flowchart LR
  DEMO[demo user] --> G1[admin]
  EXTRA[optional users] --> G2[viewer]
  G1 --> JWT1[JWT with cognito:groups]
  G2 --> JWT2[JWT with cognito:groups]
  JWT1 --> L[Lambda _is_admin]
  JWT2 --> L
```

Demo user is in **admin** via OpenTofu (`aws_cognito_user_in_group.demo_admin`). Additional viewers: `cognito_viewer_usernames` and `additional_cognito_users` in `terraform.tfvars`.

---

## 4. Request flows

### 4a. Login and load Dashboard

```mermaid
sequenceDiagram
  participant U as User
  participant CF as CloudFront
  participant S3 as S3 UI
  participant C as Cognito
  participant API as API GW + Lambda

  U->>CF: GET /
  CF->>S3: GET index.html + assets
  S3-->>U: SPA + LoginGate
  U->>C: Authenticate
  C-->>U: ID JWT + groups in claims
  U->>CF: GET /api/me Authorization Bearer
  CF->>API: JWT + X-Origin-Verify
  API-->>U: username, role, groups
  U->>CF: GET /api/assets
  API->>API: Load active_fixture + snapshot
  API-->>U: JSON assets
```

### 4b. Admin switches to enterprise fixture

```mermaid
sequenceDiagram
  participant U as Admin browser
  participant CF as CloudFront
  participant API as API GW + Lambda
  participant S3 as S3 data

  U->>CF: POST /api/admin/active-fixture {"fixture_id":"enterprise"}
  CF->>API: JWT + origin secret
  API->>API: _is_admin true
  API->>S3: PutObject active_fixture.json
  API->>S3: GetObject enterprise.json
  API-->>U: ok + counts
  U->>CF: GET /api/findings
  API->>S3: Read enterprise snapshot
  API-->>U: larger finding set
```

### 4c. Security checks (design intent)

```mermaid
sequenceDiagram
  participant Attacker as Caller without login
  participant CF as CloudFront
  participant GW as API Gateway direct URL

  Attacker->>CF: GET /api/assets no Authorization
  CF->>GW: May reach API
  GW-->>Attacker: 401 Unauthorized

  Attacker->>GW: GET /assets bypass CloudFront
  Note over GW: JWT still required
  GW-->>Attacker: 401 or 403 after auth missing wrong origin header
```

Automated proof: `secure-sandbox-deploy/deploy.ps1 -Action test-all` (includes `security-tests/smoke.ps1`).

---

## 5. Deploy pipeline (`deploy.ps1 -Action up`)

```mermaid
flowchart TD
  A[deploy.ps1 -Action up] --> B[build-all-snapshots.ps1]
  B --> C[snapshots/aws.json + enterprise.json]
  B --> D[manifest.json + active_fixture.json]
  A --> E[tofu init + apply]
  E --> F[Cognito groups Lambda IAM ...]
  A --> G[Upload snapshots + manifest to data bucket]
  A --> H[Build UI demo + overlay Dashboard + Cognito env]
  H --> I[aws s3 sync dist to UI bucket]
  I --> J[CloudFront invalidation]
  J --> K[Print site_url + demo_username]
```

| Action | Purpose |
|--------|---------|
| `data-only` | Rebuild snapshots and upload S3 only (no UI/infra) |
| `test-all` | Auth, bypass, IaC validate, secret scan, smoke tests |

**Repositories:**

| Path | Purpose |
|------|---------|
| `secure-sandbox-deploy/` | OpenTofu, Lambda, deploy scripts, Cognito UI overlay |
| `netraom-cspm-graph-demo/` | React UI and fixture source for snapshot generation |

---

## 6. Lambda API surface (cloud)

| Method / path | Auth | Notes |
|---------------|------|--------|
| `GET /health` | JWT + origin | Includes active `fixture` id |
| `GET /me` | JWT + origin | Username, groups, derived `role` |
| `GET /fixtures` | JWT + origin | Manifest + `active_fixture` |
| `POST /admin/active-fixture` | JWT + origin + **admin** | Only state-changing route |
| `GET /assets`, `/findings`, … | JWT + origin | Query `fixture` optional; pagination capped |

Implementation: `secure-sandbox-deploy/lambda/api/handler.py`.

---

## 7. Security and operations (cross-cutting)

```mermaid
flowchart TB
  subgraph controls["Controls"]
    IAM[Lambda IAM read snapshots write active_fixture only + boundary]
    RBAC[Cognito groups enforced in Lambda]
    S3H[S3 BPA SSE TLS-only versioning]
    TH[API throttle + CF geo]
    WAF2[Optional WAF rate + managed rules]
  end

  subgraph observe["Observe and cost"]
    CW[CloudWatch logs API GW + Lambda]
    SNS[SNS email on 5xx / Lambda errors / WAF]
    BUD[AWS Budget alerts]
  end

  subgraph optional2["Optional"]
    GD2[GuardDuty]
    S3LOG[S3 access logs bucket]
  end

  controls --- observe
  controls --- optional2
```

---

## 8. Slide-friendly ASCII overview

```
                    ┌─────────────────────────────────────┐
                    │           Amazon CloudFront          │
                    │  (geo, WAF, headers, /api → APIGW) │
                    └───────────┬─────────────┬────────────┘
                                │             │
                         static │             │ /api/* + JWT + origin secret
                                ▼             ▼
                         ┌──────────┐   ┌──────────────┐
                         │ S3 UI    │   │ API Gateway  │
                         │ (React)  │   │ JWT + throttle│
                         └──────────┘   └──────┬───────┘
                                               │
              User ──login──► Cognito           ▼
              (admin/viewer)            ┌──────────────┐
                                        │   Lambda     │
                                        │ RBAC + read  │
                                        └──────┬───────┘
                                               │
                         ┌─────────────────────┴─────────────────────┐
                         │ S3 data: aws.json | enterprise.json        │
                         │          manifest.json | active_fixture.json │
                         └────────────────────────────────────────────┘
```

---

## 9. Out of scope in this cloud design

| Piece | Where it lives |
|--------|----------------|
| Learn labs, Postgres, Neo4j | Local Docker in `netraom-cspm-graph-demo` |
| Live AWS account scanning | Not in this PoC — data is synthetic snapshots |
| CI/CD | Manual `deploy.ps1` |

---

## Exporting diagrams

Paste any `mermaid` block into [mermaid.live](https://mermaid.live) or render on GitHub/GitLab in this file for PNG/SVG exports.