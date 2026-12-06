# Keeping costs low

> Suggestions. This is a demo / PoC: **prefer cheap and correct over fast.** Optimize through design, not by paying for performance.

## Rules of thumb
1. **Pay per use beats pay per hour.** Lambda, S3, DynamoDB on-demand, SQS, EventBridge cost ~nothing when idle.
2. **Storage in S3 before a database.** Need to query it? Try Athena, DuckDB, or SQLite/JSON files before an always-on database.
3. **Short lives.** Anything billed per hour should have a teardown time.
4. **Tag everything** with `owner` and, if you can, `expires`, so orphans are findable.
5. **Set log retention.** CloudWatch log groups default to *never expire*.
6. **Look at the bill** a day after you deploy (Cost Explorer, grouped by service/tag) and compare to your estimate.

## Typical cost shape (rough, order of magnitude; check current pricing)

| Cheap or free when idle | Costs while it exists | Handle with care |
|---|---|---|
| S3, Lambda, SQS, SNS, EventBridge, DynamoDB on-demand, SSM Parameter Store (standard), CloudFront (low traffic), API Gateway/function URLs | Small EC2/Fargate task, ECS service, Aurora Serverless v2 minimum capacity, Secrets Manager (per secret), KMS customer keys (per key), CloudWatch dashboards/alarms | **NAT Gateway**, **load balancers**, **EKS**, always-on **RDS/Aurora/OpenSearch/Neptune**, large EBS/snapshots, cross-region/cross-AZ traffic, GuardDuty/Macie/Inspector at scale |

If you do use something from the right-hand column, write down **when you will turn it off**.

## Cheaper alternatives to reach for

| Instead of | Consider |
|---|---|
| RDS / Aurora for fixtures and small tables | S3 + Athena, DynamoDB on-demand, DuckDB/SQLite file in S3 |
| Always-on Neo4j instance | Graph as JSON in S3 loaded by a Lambda (NetworkX, which the demo already uses), Postgres graph tables, or Neo4j only during working hours |
| NAT Gateway for Lambda internet access | Keep Lambda out of the VPC; use VPC endpoints only if needed |
| Application Load Balancer | API Gateway HTTP API or Lambda function URL |
| Secrets Manager | SSM Parameter Store SecureString |
| Custom KMS key per resource | AWS-managed keys (SSE-S3 / aws/lambda) for a PoC |
| Big instance for performance | Smaller memory/CPU, accept slower, it is a demo |

## Guard rails you can set yourself
- A budget with email alerts at 50% and 80% (AWS Budgets / GCP Billing budgets).
- A daily "teardown" habit: `tofu destroy` when you stop for the day if anything is billed hourly.
- A `make destroy` target so teardown is one command.

Use [the cost worksheet](../06-templates/cost-worksheet.md) to estimate before and compare after.
