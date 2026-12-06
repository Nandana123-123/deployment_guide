# Option menu 4: API and auth

| Option | Idle cost | Notes | Pick this if |
|---|---|---|---|
| **Lambda function URL (IAM auth)** | ~0 | Simplest; callers need SigV4 | Machine-to-machine, quick tests |
| **Lambda function URL (no auth)** | ~0 | Public to the internet | Almost never; if you do, front it with CloudFront + secret header and say why |
| **API Gateway HTTP API + JWT authorizer** | ~0 | Works with Cognito/OIDC; throttling | Browser UI that signs users in |
| **API Gateway REST API** | ~0 | More features (usage plans, WAF) | You need API keys/usage plans |
| **ALB + container** | per hour | Costly for a PoC | Rarely worth it |
| **CloudFront in front of both UI and API** | low | One domain, WAF option, no CORS pain | You want a polished single origin |

## Auth options
- **Cognito user pool** (free tier is generous): learn OAuth/JWT flows.
- **IP allowlist** at CloudFront/WAF or API Gateway resource policy: simple for a team demo.
- **Shared secret header** between CloudFront and origin: lightweight, rotate it.
- **Mutual SSO** through your IdP if you can set one up.

## Always do (good habit)
- Test without credentials: you should get 401/403, not data.
- Set CORS narrowly; set throttling; log requests (without secrets).
- Return fixtures only; this is synthetic data, but still practice the habit.

## Trap
The demo API may assume it is local and open. Look at its auth and CORS assumptions before deploying it.
