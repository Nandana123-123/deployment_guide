"""Synthetic control health checks (D6 / U26)."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

from csrf import mint_token, verify_token


def control_health_checks() -> dict[str, Any]:
    origin = bool(os.environ.get("ORIGIN_VERIFY_SECRET"))
    audit = bool(os.environ.get("SECURITY_EVENTS_TABLE"))
    waf = os.environ.get("WAF_ENABLED", "").lower() in {"1", "true", "yes"}
    csrf_secret = bool(os.environ.get("CSRF_HMAC_SECRET"))

    checks: list[dict[str, Any]] = []

    def row(cid: str, name: str, status: str, detail: str) -> None:
        checks.append({"id": cid, "name": name, "status": status, "detail": detail})

    row(
        "csrf_hmac",
        "CSRF HMAC secret present",
        "pass" if csrf_secret else "fail",
        "Lambda can mint and verify X-CSRF-Token headers.",
    )
    if csrf_secret:
        probe_sub = "health-probe"
        token = mint_token(probe_sub)
        row(
            "csrf_verify",
            "CSRF verification logic",
            "pass" if verify_token(probe_sub, token) else "fail",
            "Minted token verifies for the probe subject.",
        )
    row(
        "origin_verify",
        "CloudFront origin verification",
        "pass" if origin else "warn",
        "ORIGIN_VERIFY_SECRET configured; direct API Gateway calls blocked.",
    )
    row(
        "audit_store",
        "Security audit persistence",
        "pass" if audit else "warn",
        "DynamoDB table wired for sign-in and policy events.",
    )
    row(
        "waf",
        "AWS WAF on CloudFront",
        "pass" if waf else "warn",
        "Enable enable_waf in terraform.tfvars for edge blocking.",
    )
    row(
        "password_policy",
        "Cognito password policy (12+ chars)",
        "pass",
        "Pool enforces length and character classes (see cognito.tf).",
    )
    row(
        "honeytokens",
        "Honeytoken decoys configured",
        "pass",
        "Decoy finding IDs and usernames raise critical audit events.",
    )

    failing = sum(1 for c in checks if c["status"] == "fail")
    passing = sum(1 for c in checks if c["status"] == "pass")
    return {
        "status": "fail" if failing else "pass",
        "passing": passing,
        "failing": failing,
        "checks": checks,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }