# Deploy

## Questions
- What does `plan` / change set / `sam deploy --no-execute-changeset` tell you **before** you apply?
- What tags does everything get? (`owner` at minimum; `expires` helps cleanup.)
- What is your naming scheme so two interns in one account do not collide?
- What is the **teardown order**, and does one command do it?

## Leads
- OpenTofu: `init` → `fmt` → `validate` → `plan -out` → read the plan → `apply plan`. Read for surprise deletes, `replace`, and wide IAM.
- CloudFormation/SAM: use change sets; learn the stack events tab. Know `ROLLBACK_COMPLETE` (delete it) vs `UPDATE_ROLLBACK_FAILED` (continue rollback, skipping the stuck resource).
- Use the golden modules by relative path; read each module's README and `CONTROLS.md` to learn what they enforce for you.
- Roles you create must carry the sandbox boundary and an `owner` tag ([fixed limits](../00-start-here/fixed-limits.md)).
- Stage things: storage and IAM first, compute next, public exposure last.

## Teardown tips
- Buckets with objects: empty them (or `force_destroy` in a PoC) before destroy.
- Lambda in a VPC can leave ENIs for a while; destroy may wait.
- KMS keys schedule deletion (7+ days); you keep paying until then; prefer AWS-managed keys for throwaway work.
- After destroy, search by tag for strays: Resource Groups Tagging API / Tag Editor (`aws resourcegroupstaggingapi get-resources --tag-filters Key=owner,Values=<you>`).
- CloudWatch log groups created implicitly by Lambda survive stack deletion unless you manage them.

## Pitfalls
- Console clicks that create drift.
- Applying in the wrong account/profile. Run `aws sts get-caller-identity` first, every time.
