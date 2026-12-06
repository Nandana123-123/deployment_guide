# Option menu 7: secrets and config

| Option | Cost | Pick this if | Trap |
|---|---|---|---|
| **Environment variables (non-secret)** | none | Region, bucket names, feature flags | Anyone with function read sees them; never secrets |
| **SSM Parameter Store, standard/SecureString** | free (standard) | Config and a few secrets | Throughput limits; fine for a PoC |
| **Secrets Manager** | per secret/month | Rotation, DB creds | Costs add up; prefer SSM unless you want to learn rotation |
| **Generated at deploy time** (random_password) | none | Throwaway demo secrets | Lands in state; protect state |
| **No secret at all** (IAM roles, OIDC) | none | Almost always possible | Best option: nothing to leak |

## Guidance
- Ask first: "do I really need a secret?" IAM roles replace most of them.
- Never log secrets; never commit them; rotate any that leaked.
- Tag config clearly and keep a list of everything in `outputs` that is sensitive (`sensitive = true`).
