# Track: CIEM (identities and entitlements)

**Goal:** answer "who (or what) can do what to which resource, and is that too much?"

## Ideas
- Inventory identities: roles, users, groups, policies (`iam:List*`, `iam:GetAccountAuthorizationDetails`; read-only).
- **Effective permissions**: use `iam:SimulatePrincipalPolicy` for chosen actions and resources, or evaluate policy documents yourself.
- Flag: admin-equivalent roles, wildcard actions/resources, `iam:PassRole` + compute combinations, roles assumable by `*` or external accounts without an external ID, unused access (IAM *access advisor* last-accessed data).
- Add **identity nodes and edges** to your graph (`role → can read → bucket`); then ask graph questions: "what can reach the payments bucket?" Compare with the demo's patterns (T1-T9) for style.
- Add a **risk score** per identity (simple and explainable beats clever).
- Use **IAM Access Analyzer** (external access findings) as a second opinion on your own logic.
- Stretch: suggest a **least-privilege policy** from last-accessed data or CloudTrail.

## Cheap approach
All IAM read APIs are free. A daily Lambda writing JSON to S3 is enough.

## Security caveat
Your collector role gets broad **read** on IAM metadata: keep it read-only, scoped to the account, no secrets (IAM does not expose them anyway). Note that bounded sandbox roles cannot do IAM writes; that is expected.

## Done looks like
The UI/API can list identities with their riskiest permissions and show one path from a risky identity to a sensitive resource.
