# Maintain

## What will rot in a month?
Orphaned resources, forgotten schedules, growing logs and buckets, stale dependencies, drifted infra, outdated docs.

## Leads
- **Tags**: `owner`, `expires`; run a monthly "find my stuff" search.
- **Drift**: `tofu plan` with no changes should be clean; if not, decide import, revert or accept.
- **Lifecycle rules**: expire old objects, abort incomplete multipart uploads, set log retention.
- **Cost review**: five minutes with Cost Explorer once a week.
- **Docs**: keep the runbook alive; every incident should add or fix one line.
- **Teardown**: finish by destroying and verifying nothing billable remains ([checklist](../06-templates/teardown-checklist.md)).

## Questions
- Could a teammate operate this from your README and runbook alone?
- What would you automate first if this ran for six months?
