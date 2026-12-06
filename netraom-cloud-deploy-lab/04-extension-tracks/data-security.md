# Track: data security

**Goal:** find where sensitive data lives and whether it is exposed.

## Ideas
- Inventory data stores: S3 buckets, DynamoDB tables (public access, encryption, versioning, logging, replication, lifecycle).
- Create **synthetic sensitive data** (fake emails, fake card numbers, fake IDs) in a sandbox bucket named like `customer-payments`.
- **Classify**: a Lambda samples a bounded number of objects (cap by count and bytes) and matches simple patterns (regex + checksum such as Luhn).
- **Link to exposure** in the graph: "public or over-permissioned path → bucket tagged/classified sensitive" is a toxic combination. Reuse the demo's combo idea.
- Findings for: unencrypted sensitive bucket, public ACL/policy, no access logging, cross-account access, no lifecycle/retention.
- Stretch: compare with **Amazon Macie** in a tiny scope for a short time (it costs; read pricing first) to see what a managed service adds.

## Cheap approach
Sampling with a hard cap keeps Lambda and S3 request costs trivial.

## Security caveat
Real data never goes here. Your classifier should store **findings (location and type)**, not the matched values.

## Done looks like
A seeded sensitive bucket is found, classified, shown with its exposure, and a fix (block public access) makes the finding resolve on the next run.
