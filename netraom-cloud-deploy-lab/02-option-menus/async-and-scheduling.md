# Option menu 6: async work, scheduling, scanning

Scans (or loads) take longer than a request. Where do they run, and who starts them?

| Need | Option | Idle cost | Notes |
|---|---|---|---|
| Trigger on a timer | **EventBridge Scheduler / rules** | ~0 | Cron or rate; the module `aws-messaging` has rules |
| Queue work | **SQS (+ DLQ)** | ~0 | Retries, backpressure; always add a dead-letter queue |
| Fan out | **SNS** | ~0 | One event, many consumers |
| Multi-step workflows | **Step Functions** | per state transition | Visual debugging; keep state counts low |
| Long jobs | **Fargate task / Batch** | per run | Past 15 minutes or large memory |
| React to cloud events | **EventBridge rules on CloudTrail events** | ~0 | The basis of the CDR track |

## Ideas
- A simple flow: schedule → queue → Lambda → S3 (raw) → Lambda → S3 (normalized) → graph builder.
- Make each step idempotent and log a run id so you can trace one run end-to-end.
- Decide what happens on partial failure (some services fail to scan): do you keep old results? how do you show it?

## Traps
- No DLQ means silent loss.
- Visibility timeout shorter than the function timeout causes duplicate processing.
- Schedules left running every minute create cost and noise; start them disabled.
