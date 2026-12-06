# Secure

See [good habits](../00-start-here/good-habits.md) for the checklist and [threat-model](../06-templates/threat-model.md) for a template.

## Questions
- What is reachable from the internet? From other accounts?
- If a credential leaked, what could it do? What is the blast radius?
- Where does data sit, is it encrypted, who can read it?
- Can I prove it (a `curl`, a policy simulation, a scan)?

## Leads
- Draw trust boundaries on paper: browser → CDN → API → data. Note authentication at each hop.
- Run a free scan: `checkov -d .`, `trivy config .`, `tflint`. Triage; record intended exceptions with a reason.
- Try to attack your own deploy: unauthenticated request, wrong-tenant id, oversized payload, path traversal in object keys.
- Review IAM with the Policy Simulator and IAM Access Analyzer (free; shows external access).
- Confirm S3 Block Public Access is on at the account and bucket level.
- Avoid long-lived keys: SSO for people, roles for workloads, OIDC for CI.

## Pitfalls
- Wildcards in resource policies.
- Public buckets or open security groups "just for the demo".
- Logging sensitive request bodies.
