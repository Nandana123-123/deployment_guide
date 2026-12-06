# Monitor

## Questions
- How would you know the scan ran, how long it took, and whether it failed?
- How would you know the bill is going up?
- Who gets told, and how?

## Leads
- **Logs**: structured JSON, `run_id`, retention 7-14 days.
- **Metrics**: Lambda Errors/Duration/Throttles, SQS age of oldest message and DLQ depth, API 4xx/5xx.
- **Alarms (few and meaningful)**: DLQ not empty, error rate, budget threshold. Send to email via SNS.
- **Billing**: an AWS Budget with alerts at 50% and 80%; Cost Explorer grouped by tag.
- **A heartbeat**: write a small "last successful run" object/parameter and expose it in the UI or API.
- **CloudTrail**: confirm it is on; know how to search it.

## Cost note
Dashboards, alarms, and log ingestion cost money. Start with three alarms and one dashboard, no more.

## Pitfall
Alarms with no action are noise. Each one should say what to do when it fires (put that in the runbook).
