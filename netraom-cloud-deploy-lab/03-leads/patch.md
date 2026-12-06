# Patch

## What goes stale?
- Lambda runtimes (Python/Node versions get deprecated).
- Dependencies (`requirements.txt`, `package.json`): CVEs appear.
- Container base images and OS packages.
- Provider/module versions (`~> 6.0` etc.), CLI tools.
- AMIs, if you run EC2.

## Leads
- Pin versions, then update on purpose: Dependabot/Renovate on your repo, or a monthly reminder.
- `pip-audit`, `npm audit`, `trivy image`, `trivy fs` for quick scans.
- Practice a patch: bump a vulnerable dependency, rebuild, redeploy, verify, and note the rollback path.
- Know how to roll back: previous Lambda version/alias, previous image tag, `git revert` + apply.
- For EC2, prefer replacing the instance (new AMI) over patching in place; use SSM Session Manager, not open SSH.

## Questions
- How would you know a patch is needed? (alerts, scans, advisories)
- How would you know a patch broke something? (tests, canary invoke, alarms)
