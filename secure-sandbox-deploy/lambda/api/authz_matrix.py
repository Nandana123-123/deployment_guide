"""Explicit route authorization matrix (I14)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Role = Literal["public", "authenticated", "admin"]


@dataclass(frozen=True)
class RoutePolicy:
    method: str
    path: str
    role: Role
    step_up: bool = False
    audit_writes: bool = False


# Keep in sync with handler routes (test_authz_matrix.py guards drift).
ROUTE_POLICIES: tuple[RoutePolicy, ...] = (
    RoutePolicy("GET", "/health", "public"),
    RoutePolicy("GET", "/security/csrf", "authenticated"),
    RoutePolicy("POST", "/security/session-established", "authenticated", audit_writes=True),
    RoutePolicy("GET", "/me", "authenticated"),
    RoutePolicy("GET", "/fixtures", "authenticated"),
    RoutePolicy("POST", "/admin/active-fixture", "admin", step_up=True, audit_writes=True),
    RoutePolicy("GET", "/security/overview", "authenticated"),
    RoutePolicy("GET", "/security/controls", "authenticated"),
    RoutePolicy("GET", "/security/events", "admin"),
    RoutePolicy("GET", "/security/my-activity", "authenticated"),
    RoutePolicy("GET", "/security/usage", "authenticated"),
    RoutePolicy("GET", "/security/control-health", "authenticated"),
    RoutePolicy("GET", "/security/heartbeat", "authenticated"),
    RoutePolicy("GET", "/security/posture-history", "authenticated"),
    RoutePolicy("POST", "/security/simulate", "authenticated"),
    RoutePolicy("GET", "/security/identities", "authenticated"),
    RoutePolicy("GET", "/security/digest", "authenticated"),
    RoutePolicy("GET", "/security/controls/*/evidence", "authenticated"),
    RoutePolicy("GET", "/security/alerts", "authenticated"),
    RoutePolicy("GET", "/findings/triage", "authenticated"),
    RoutePolicy("POST", "/findings/triage/*", "admin", step_up=False, audit_writes=True),
    RoutePolicy("GET", "/assets", "authenticated"),
    RoutePolicy("GET", "/assets/*", "authenticated"),
    RoutePolicy("GET", "/findings", "authenticated"),
    RoutePolicy("GET", "/findings/facets", "authenticated"),
    RoutePolicy("GET", "/findings/*/path", "authenticated"),
    RoutePolicy("GET", "/graph/nodes/*/neighborhood", "authenticated"),
    RoutePolicy("GET", "/learn/*", "authenticated"),
    RoutePolicy("POST", "/learn/*", "authenticated", audit_writes=True),
)


def match_policy(method: str, path: str) -> RoutePolicy | None:
    method = method.upper()
    for policy in ROUTE_POLICIES:
        if policy.method != method:
            continue
        p = policy.path
        if p == path:
            return policy
        if p.endswith("*") and path.startswith(p.removesuffix("*").rstrip("/")):
            return policy
        if "/*/" in p:
            prefix, suffix = p.split("/*/", 1)
            if path.startswith(prefix + "/") and path.endswith("/" + suffix):
                return policy
    return None


def role_allows(policy: RoutePolicy, *, is_admin: bool, authenticated: bool) -> bool:
    if policy.role == "public":
        return True
    if policy.role == "authenticated":
        return authenticated
    if policy.role == "admin":
        return authenticated and is_admin
    return False