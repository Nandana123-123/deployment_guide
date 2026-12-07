"""Feature rollout status (Live / Partial / Planned) per control."""

from __future__ import annotations

from typing import Any

# Honest status for demo — keep in sync with NEW_FEATURES.md / features.json
ROLLOUT: dict[str, dict[str, str]] = {
    "password_hashing": {"rollout": "live", "note": "Cognito pool policy enforced."},
    "login_lockout": {"rollout": "live", "note": "SPA + Cognito + API throttle."},
    "mfa": {"rollout": "live", "note": "Optional TOTP in pool."},
    "csrf": {"rollout": "live", "note": "HMAC on writes."},
    "step_up": {"rollout": "live", "note": "auth_time window on fixture switch."},
    "honeytokens": {"rollout": "live", "note": "Decoy IDs in API."},
    "control_health": {"rollout": "live", "note": "Synthetic canary checks."},
    "session_rotation": {"rollout": "live", "note": "Tokens + CSRF refresh."},
    "parameterized_data": {"rollout": "live", "note": "Read-only snapshots."},
    "xss_csp": {"rollout": "live", "note": "CloudFront CSP + escaping."},
    "secrets_env": {"rollout": "partial", "note": "Secrets Manager migration planned."},
    "passkeys": {"rollout": "planned", "note": "WebAuthn for admins not built yet."},
    "origin_verify": {"rollout": "live", "note": "Edge header required."},
    "audit_log": {"rollout": "live", "note": "DynamoDB audit store."},
    "waf": {"rollout": "partial", "note": "Optional via terraform.tfvars."},
}


def attach_rollout(controls: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for row in controls:
        meta = ROLLOUT.get(row["id"], {"rollout": "live", "note": ""})
        out.append({**row, "rollout": meta["rollout"], "rollout_note": meta.get("note", "")})
    if not any(c["id"] == "passkeys" for c in out):
        out.append(
            {
                "id": "passkeys",
                "name": "Passkey sign-in",
                "status": "optional",
                "detail": "Phishing-resistant sign-in for admins. Not built yet.",
                "frameworks": ["NIST IA-2(1)"],
                "owner": "platform",
                "rollout": "planned",
                "rollout_note": "Planned in FUTURE_FINAL phase 4.",
            }
        )
    return out