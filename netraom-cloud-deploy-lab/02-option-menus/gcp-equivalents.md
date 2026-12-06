# Option menu 9: GCP equivalents

If you are working in the GCP sandbox project, here is a rough mapping. Verify service names and limits in current docs.

| AWS idea | GCP idea | Notes |
|---|---|---|
| S3 | Cloud Storage (GCS) | Uniform bucket-level access, public access prevention |
| Lambda | Cloud Functions (2nd gen) / Cloud Run functions | |
| Fargate task | Cloud Run (service or job) | Scales to zero; good fit for the demo container |
| API Gateway | API Gateway / Cloud Run with IAM or IAP | |
| CloudFront + S3 | Cloud CDN + GCS, or Firebase Hosting | |
| DynamoDB | Firestore | |
| Athena | BigQuery (external tables over GCS) | Mind scan costs |
| SQS / SNS | Pub/Sub | |
| EventBridge | Eventarc / Cloud Scheduler | |
| SSM / Secrets Manager | Secret Manager | |
| IAM roles | Service accounts + Workload Identity Federation | Avoid service-account keys |
| CloudTrail | Cloud Audit Logs | |
| CloudFormation | Deployment Manager / Terraform | Terraform is the common choice |

## GCP habits
- Enable only the APIs you need; they are off by default.
- Prefer Workload Identity Federation to JSON keys; JSON keys are long-lived credentials.
- Give each service its own service account.
- Budgets and alerts in Billing; labels instead of tags.
