# Teardown checklist

- [ ] `aws sts get-caller-identity` (right account?)
- [ ] `tofu destroy` / `sam delete` / delete stacks, and it finished without errors
- [ ] Buckets empty and deleted (including versioned objects and logging buckets)
- [ ] CloudWatch log groups deleted or expiring
- [ ] KMS keys: pending deletion (or you used managed keys)
- [ ] ECR images, snapshots, EBS volumes, Elastic IPs, NAT gateways, load balancers: none left
- [ ] Schedules/rules disabled or deleted
- [ ] Tag search shows nothing of yours:
  `aws resourcegroupstaggingapi get-resources --tag-filters Key=owner,Values=<you>`
- [ ] Cost Explorer a day later shows spend flat at zero for your tag
- [ ] Notes saved (design note, runbook, debug log)
