"""Synthetic identity blast radius (demo only)."""

from __future__ import annotations

from typing import Any

IDENTITIES: tuple[dict[str, Any], ...] = (
    {
        "id": "viewer-user",
        "name": "viewer-user",
        "type": "Cognito user (viewer)",
        "risk": "low",
        "reaches": 3,
        "detail": "Read-only access to the active snapshot. Can reach 3 resources, none sensitive.",
    },
    {
        "id": "admin-user",
        "name": "admin-user",
        "type": "Cognito user (admin)",
        "risk": "high",
        "reaches": 41,
        "detail": "Can switch datasets and read the full audit log. Reaches 41 resources, including the audit table.",
    },
    {
        "id": "api-lambda-role",
        "name": "api-lambda-role",
        "type": "IAM role (Lambda)",
        "risk": "high",
        "reaches": 17,
        "detail": "Runs the API. A wildcard policy would let it reach 17 resources, including snapshot storage.",
    },
    {
        "id": "ci-deploy-role",
        "name": "ci-deploy-role",
        "type": "IAM role (OIDC CI)",
        "risk": "critical",
        "reaches": 64,
        "detail": "Deploy role with broad permissions. Stealing its session could reach 64 resources. Scope it down first.",
    },
)


def list_identities() -> list[dict[str, Any]]:
    return list(IDENTITIES)