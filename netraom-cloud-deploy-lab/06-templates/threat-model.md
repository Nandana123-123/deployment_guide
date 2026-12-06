# Threat model (10 minutes)

## What am I protecting?
(Data, credentials, the account itself, my bill.)

## Entry points
| Entry point | Who can reach it | Authentication | Notes |
|---|---|---|---|
| | | | |

## Questions (STRIDE-lite)
- **Spoofing:** can someone pretend to be a user or service?
- **Tampering:** can someone change data or code in transit or at rest?
- **Repudiation:** can I tell who did what (logs, CloudTrail)?
- **Information disclosure:** what leaks if a bucket/URL/log is exposed?
- **Denial of service / cost:** can someone make my bill explode (open endpoint, unbounded retries)?
- **Elevation of privilege:** what can each role do if its credentials leak?

## Top 3 risks and what I did about each
1.
2.
3.
