# Good habits: security

> Suggestions you can self-review against. Not a pass/fail gate.

## Identity and access
- Use SSO for yourself. Avoid creating IAM access keys. For CI, prefer OIDC federation.
- Give each workload its own role with only the actions and resources it needs. Start narrow, widen when you see a specific `AccessDenied`.
- Avoid `"Action": "*"` and `"Resource": "*"` unless you can explain why.
- Use external IDs on any cross-account role someone else (or something else) will assume.

## Data
- Block public access on buckets; require TLS; enable encryption (SSE-S3 is fine for a PoC, KMS if you want to learn it).
- Do not commit secrets, `.tfvars` with secrets, or state files. Add `*.tfstate*` and `.terraform/` to `.gitignore`.
- Keep secrets in SSM Parameter Store (SecureString) or Secrets Manager (costs per secret).
- Remember that **state files can contain secrets in plain text**. Treat them like secrets.

## Network
- Prefer no public IPs. Prefer serverless and managed services that need no inbound ports.
- Every endpoint you expose: check it **unauthenticated** (`curl` without credentials) and confirm you get 401/403.
- If you open a security group, say why and close it afterwards. Never `0.0.0.0/0` on SSH/RDP.

## Supply chain
- Pin versions: provider versions, module refs, container base images, Python/Node dependencies.
- Run a free scan once before you finish: `tofu validate`, `tflint`, `checkov -d .` or `trivy config .`, `pip-audit` / `npm audit`.
- If you silence a finding, write one line saying why.

## Observability
- Turn on logs with a short retention (7 to 14 days).
- Keep CloudTrail in mind: it records who did what. It is the first place to look when something odd happened.

## A mini threat model (10 minutes)
Use [threat-model.md](../06-templates/threat-model.md): list what you expose, who can reach it, and what a leaked credential could do.

## Self-review before you call it done
- [ ] Nothing public that I did not intend
- [ ] No static keys or secrets in code, state, or git history
- [ ] Roles are narrow and tagged
- [ ] Logs exist and have retention
- [ ] I checked the endpoint without credentials
- [ ] I can destroy everything
