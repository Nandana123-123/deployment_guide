# System design — secure sandbox CSPM deploy

Architecture for the **netraom cloud deploy lab**: OpenTofu on AWS, Cognito auth, CloudFront + S3 UI, API Gateway + Lambda, synthetic CSPM data in S3. Production runs in AWS; your machine only runs `deploy.ps1`.

Related docs: [secure-sandbox-deploy/README.md](secure-sandbox-deploy/README.md), [secure-sandbox-deploy/HOW-TO-RUN.md](secure-sandbox-deploy/HOW-TO-RUN.md), [secure-sandbox-deploy/SECURITY.md](secure-sandbox-deploy/SECURITY.md).

---

## 1. High-level context

```mermaid
flowchart TB
  subgraph dev["Your machine (deploy only)"]
    PS[deploy.ps1]
    SNAP[generate_snapshot.py]
    UI[React build + Cognito overlay]
    TOFU[OpenTofu apply/destroy]
  end

  subgraph aws["AWS ap-south-1 (typical)"]
    CF[CloudFront]
    subgraph app["Runtime app"]
      COG[Cognito User Pool]
      APIGW[HTTP API + JWT authorizer]
      LAM[Lambda Python API]
      S3UI[S3 UI bucket]
      S3DATA[S3 data bucket]
    end
    subgraph optional["Optional"]
      WAF[WAF on CloudFront]
      GD[GuardDuty]
    end
    OBS[CloudWatch + SNS alarms + Budget]
  end

  USER[Browser / Judge]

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

**Summary:** Serverless runtime (no VMs). Snapshot + UI build and infrastructure are applied via `deploy.ps1 -Action up`.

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
  end

  subgraph api_path["API path"]
    GW[API Gateway HTTP API]
    JWT[JWT authorizer Cognito issuer + audience]
    LA[Lambda api read-only]
  end

  subgraph storage["S3 private"]
    UIB[UI bucket OAC only]
    DATB[data bucket snapshot.json]
  end

  B -->|HTTPS site URL| edge
  edge -->|default /*| UIB
  edge -->|/api/* + Authorization| GW
  B -->|login tokens| POOL
  POOL --> CLIENT
  CLIENT --> B
  FN --> GW
  SECHDR --> GW
  JWT --> GW
  GW --> LA
  LA -->|GetObject api/snapshot.json| DATB
```

| Component | Role |
|-----------|------|
| **CloudFront** | Single HTTPS entry: static UI + `/api/*` proxied to API Gateway |
| **S3 UI** | Built React app; no public access — only CloudFront OAC |
| **Cognito** | Login; SPA gets JWT; optional MFA (TOTP) |
| **API Gateway** | JWT required on `/{proxy+}` and `/health` |
| **Lambda** | Serves assets/findings from `snapshot.json`; checks origin secret so raw API URL is not a useful bypass |
| **S3 data** | `api/snapshot.json` (synthetic CSPM data from demo fixtures) |

---

## 3. Request flows

### 3a. Login and load Dashboard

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
  U->>C: Authenticate demo user
  C-->>U: ID / access JWT
  U->>CF: GET /api/assets Authorization Bearer JWT
  Note over CF: Strip /api → /assets<br/>Add X-Origin-Verify
  CF->>API: Forward with JWT
  Note over API: JWT authorizer validates Cognito
  API->>API: Lambda reads snapshot
  API-->>U: JSON assets
```

### 3b. Security checks (design intent)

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

Automated proof: `secure-sandbox-deploy/deploy.ps1 -Action test-all`.

---

## 4. Deploy pipeline (`deploy.ps1 -Action up`)

```mermaid
flowchart TD
  A[deploy.ps1 -Action up] --> B[Python generate_snapshot]
  B --> C[lambda/api/data/snapshot.json]
  A --> D[tofu init + apply]
  D --> E[Create/update Cognito CF API Lambda S3 ...]
  A --> F[aws s3 cp snapshot to data bucket]
  A --> G[Build UI demo + overlay + VITE Cognito IDs]
  G --> H[aws s3 sync dist to UI bucket]
  H --> I[CloudFront invalidation]
  I --> J[Print site_url + demo_username]
```

**Repositories:**

| Path | Purpose |
|------|---------|
| `secure-sandbox-deploy/` | OpenTofu, Lambda, deploy scripts, Cognito UI overlay |
| `netraom-cspm-graph-demo/` | React UI and fixture input for snapshot generation |

---

## 5. Security and operations (cross-cutting)

```mermaid
flowchart TB
  subgraph controls["Controls"]
    IAM[Lambda IAM read data/* only + permissions boundary]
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

## 6. Slide-friendly ASCII overview

```
                    ┌─────────────────────────────────────┐
                    │           Amazon CloudFront          │
                    │  (geo, headers, /api → API GW, OAC)  │
                    └───────────┬─────────────┬────────────┘
                                │             │
                         static │             │ /api/* + JWT
                                ▼             ▼
                         ┌──────────┐   ┌──────────────┐
                         │ S3 UI    │   │ API Gateway  │
                         │ (React)  │   │ JWT + throttle│
                         └──────────┘   └──────┬───────┘
                                               │
                    User ──login──► Cognito      ▼
                                         ┌──────────┐
                                         │  Lambda  │
                                         └────┬─────┘
                                              │ read
                                              ▼
                                         ┌──────────┐
                                         │ S3 data  │
                                         │ snapshot │
                                         └──────────┘
```

---

## 7. Out of scope in this cloud design

| Piece | Where it lives |
|--------|----------------|
| Learn labs, Postgres, Neo4j | Local Docker in `netraom-cspm-graph-demo` |
| Live AWS account scanning | Not in this PoC — data is synthetic snapshot |

---

## Exporting diagrams

Paste any `mermaid` block into [mermaid.live](https://mermaid.live) or render on GitHub/GitLab in this file for PNG/SVG exports.