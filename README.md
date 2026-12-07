# CSPM cloud deployment (secure sandbox)

Monorepo for the **netraom cloud deploy lab**: OpenTofu infrastructure, Lambda API, Cognito auth, CloudFront UI, and the CSPM graph demo sources used to build the site.

## Layout

| Folder | Purpose |
|--------|---------|
| [`secure-sandbox-deploy/`](secure-sandbox-deploy/) | Deploy scripts, OpenTofu (`infra/`), Lambda API, Cognito UI overlay |
| [`netraom-cspm-graph-demo/`](netraom-cspm-graph-demo/) | React UI, fixtures, local Docker stack (build input for cloud UI) |
| [`netraom-cloud-deploy-lab/`](netraom-cloud-deploy-lab/) | Lab guidance (brief, option menus, templates) |
| [`docs/FEATURES.md`](docs/FEATURES.md) | **Feature index** → demo guide for presentations |

## Quick start (cloud)

1. Install OpenTofu, AWS CLI, Node 20+, Python 3.11+.
2. Copy `secure-sandbox-deploy/infra/terraform.tfvars.example` → `terraform.tfvars` and fill in account, boundary ARN, **demo password**, budget email.
3. `aws sso login` with your sandbox profile.
4. From **`secure-sandbox-deploy`**:

   ```powershell
   .\deploy.ps1 -Action up
   ```

See [`secure-sandbox-deploy/docs/FEATURES-ADDED.md`](secure-sandbox-deploy/docs/FEATURES-ADDED.md) (demo feature list), [`secure-sandbox-deploy/HOW-TO-RUN.md`](secure-sandbox-deploy/HOW-TO-RUN.md), [`PROJECT_DOCUMENTATION.md`](PROJECT_DOCUMENTATION.md), and [`secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md`](secure-sandbox-deploy/SECURITY-FEATURES-GUIDE.md).

## Security note

`terraform.tfvars` is **gitignored** — never commit real passwords or account-specific secrets. Use `terraform.tfvars.example` as the template.