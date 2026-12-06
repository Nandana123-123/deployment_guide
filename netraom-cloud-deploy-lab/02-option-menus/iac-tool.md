# Option menu 1: IaC tool

| Option | Strengths | Watch out for | Pick this if |
|---|---|---|---|
| **OpenTofu + `netraom-tofu-modules`** | Hardened defaults, tags, boundary wiring, tests; transferable to Terraform | Modules enforce choices (boundary required, `service` registry); you learn the module's opinions | You want to see "golden path" infrastructure and move fast on S3/Lambda/DynamoDB/SQS/static site |
| **Plain Terraform/OpenTofu resources** | Full control, best for learning the provider; modules still usable for parts | You must remember every secure default yourself | You want to understand what the modules hide |
| **CloudFormation** | Native, no state file to store, rollback built in, StackSets, console visibility | Verbose YAML, slow feedback, `ROLLBACK_FAILED` states | You want to learn the AWS-native deployment engine (which SAM compiles to) |
| **SAM** | Concise serverless (Lambda, API, tables, queues), `sam local`, `sam sync` fast loop | Mostly serverless; it is CloudFormation underneath | Your design is mostly Lambda + API Gateway/function URL + SQS/DynamoDB |
| **CDK** | Real languages, loops and abstractions | Adds a bootstrap stack and toolchain; synthesizes to CloudFormation | You prefer Python/TypeScript and want constructs |
| **gcloud / Deployment Manager / Terraform on GCP** | See the GCP mirror | | GCP track |

## Cost / security / effort
- Cost of the tool itself is nil; cost comes from what you deploy.
- Security: avoid putting secrets in templates or state; remember state/outputs may contain sensitive values.
- Effort: SAM and OpenTofu modules are fastest for serverless; CloudFormation is slowest to iterate.

## Traps
- Mixing tools on the same resources (console edits + IaC) causes drift. Pick one owner per resource.
- A failed CloudFormation stack stays in `ROLLBACK_COMPLETE`; delete and recreate, do not hammer redeploy.
- Tofu `destroy` can hang on non-empty buckets, ENIs, and KMS key deletion windows.

## Mixing is fine
A common blend: tofu modules for storage/queues/roles, SAM for the function code, because you learn both.
