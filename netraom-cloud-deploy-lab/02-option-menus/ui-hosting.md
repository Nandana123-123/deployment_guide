# Option menu 5: UI hosting

| Option | Idle cost | Notes | Pick this if |
|---|---|---|---|
| **S3 (private) + CloudFront** (module `aws-static-site`) | ~0 | HTTPS, security headers, SPA routing; needs a us-east-1 provider alias | Default for a static React build |
| **Same, with WAF** | adds a monthly fee | Rate limiting + managed rules | Only if you want to learn WAF |
| **S3 website endpoint (public)** | ~0 | HTTP only, public bucket | Avoid; you lose the security lessons |
| **Amplify Hosting** | low | Git-connected deploys | You want CI built in |
| **Run the UI inside a container with the API** | compute cost | Simpler wiring | Everything is on one Fargate/EC2 box |

## Guidance
- Build the UI once (`npm run build`), upload to the private bucket, invalidate the CDN cache.
- Point the UI at the API URL through a build-time or runtime config file; avoid hardcoding.
- Check the browser console for CORS and mixed-content errors; they are the usual "UI shows nothing" cause.

## Trap
CloudFront changes take minutes to deploy and caches aggressively; remember to invalidate when debugging.
