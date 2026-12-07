"""Decoy identifiers (D1). Access attempts are audited; credentials are fake and non-functional."""

from __future__ import annotations

from typing import Any, Callable

# Synthetic decoys only — never create these users in Cognito.
HONEY_FINGERPRINTS: frozenset[str] = frozenset(
    {
        "fp:honey:decoy-admin",
        "fp:honey:crown-jewels",
        "FP-HONEY-VAULT-001",
    }
)
HONEY_USERNAMES: frozenset[str] = frozenset(
    {
        "decoy-admin@honeypot.invalid",
        "vault-reader@honeypot.invalid",
    }
)


def is_honey_fingerprint(fp: str) -> bool:
    normalized = fp.strip()
    if not normalized:
        return False
    low = normalized.lower()
    return low in {x.lower() for x in HONEY_FINGERPRINTS} or low.startswith("fp:honey:")


def is_honey_username(username: str | None) -> bool:
    if not username:
        return False
    low = username.strip().lower()
    return low in {x.lower() for x in HONEY_USERNAMES}


def record_honey_access(
    record: Callable[..., Any],
    *,
    kind: str,
    username: str | None,
    ip: str | None,
    detail: str,
) -> None:
    record(
        "honeytoken_access",
        "critical",
        username=username,
        ip=ip,
        detail=f"{kind}: {detail}",
    )