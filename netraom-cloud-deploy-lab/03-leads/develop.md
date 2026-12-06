# Develop

## Questions
- What config does the demo read from the environment? Which values change between local and cloud (URLs, bucket names, DB hosts)?
- Which parts of the demo assume Docker, local disks, or open ports?
- Can you run the handler **locally against fixtures** before deploying? (`sam local invoke`, a small test harness, or plain pytest.)
- What is the smallest slice you can deploy and verify?

## Leads
- Keep code and infrastructure in separate folders but the same repo; change them together.
- Write one test that loads `fixtures/normalized/*.json` and checks the expected finding/combos. Run it in CI or `make test`.
- Package carefully: Lambda zip size limits, native dependencies (build for the target architecture), layers vs containers.
- Structured logs (JSON with a `run_id`) make debugging much easier later.
- Use the demo's schemas (`vendor/netraom-contracts`) to validate input and output at the boundary.

## Pitfalls
- "Works on my machine": different Python version/arch in Lambda.
- Hardcoded `localhost` URLs.
- Reading config at import time so tests cannot override it.
