# More ideas

- **Your own small scanner**: boto3/gcloud → raw JSON in S3 → normalized (demo schema). Then run the demo rules on real sandbox inventory.
- **Drift detection**: scheduled `tofu plan -detailed-exitcode` or CloudFormation drift detection → finding.
- **Remediation with approval**: a Lambda that fixes one thing (e.g. enable Block Public Access) only after a human approves (SNS email link or manual trigger).
- **Attack path queries**: extend your graph with network and identity edges; find "internet → compute → role → data".
- **Compliance mapping**: map rules to CIS controls; show a coverage table.
- **GCP parity**: replicate one service and one rule on GCP; compare the data shape to the AWS one.
- **Cost-aware design**: add a "cost per scan" metric and make it visible.
- **Multi-account**: a read-only role assumable from a second account with an external ID.
- **Chaos drill**: break something on purpose (remove a permission) and measure how fast you notice.
