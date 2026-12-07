"""What-if fix simulator (read-only, server-side score)."""

from __future__ import annotations

from typing import Any

FIX_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "s3_public",
        "title": "Close public S3 bucket access",
        "severity": "critical",
        "points": 12,
        "area": "storage",
        "effort": 2,
    },
    {
        "id": "iam_wildcard",
        "title": "Remove wildcard IAM on the API role",
        "severity": "critical",
        "points": 10,
        "area": "identity",
        "effort": 3,
    },
    {
        "id": "mfa_admin",
        "title": "Require MFA for the admin group",
        "severity": "high",
        "points": 8,
        "area": "identity",
        "effort": 2,
    },
    {
        "id": "sg_ssh",
        "title": "Close port 22 on the security group",
        "severity": "high",
        "points": 6,
        "area": "network",
        "effort": 2,
    },
    {
        "id": "rotate_origin",
        "title": "Rotate the origin-verify secret",
        "severity": "medium",
        "points": 4,
        "area": "secrets",
        "effort": 1,
    },
)

AREA_LABELS = {
    "identity": "Identity",
    "network": "Network",
    "storage": "Storage",
    "logging": "Logging",
    "secrets": "Secrets",
}


def default_area_scores(base_score: int) -> dict[str, int]:
    """Scale default area bars from overall posture (synthetic demo)."""
    factor = max(0.35, min(1.0, base_score / 100))
    return {
        "identity": max(15, min(100, int(30 * factor + base_score * 0.1))),
        "network": max(15, min(100, int(45 * factor + base_score * 0.08))),
        "storage": max(10, min(100, int(25 * factor + base_score * 0.12))),
        "logging": max(40, min(100, int(70 * factor))),
        "secrets": max(15, min(100, int(35 * factor + base_score * 0.05))),
    }


def grade_from_score(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    return "F"


def simulate(base_score: int, fix_ids: list[str]) -> dict[str, Any]:
    known = {f["id"]: f for f in FIX_CATALOG}
    applied = [known[fid] for fid in fix_ids if fid in known]
    bonus = sum(int(f["points"]) for f in applied)
    projected = max(0, min(100, base_score + bonus))
    areas = default_area_scores(base_score)
    for fix in applied:
        area = str(fix["area"])
        bump = min(100, int(fix["points"]) * 2)
        areas[area] = min(100, areas.get(area, 30) + bump)
    return {
        "base_score": base_score,
        "projected_score": projected,
        "grade": grade_from_score(projected),
        "applied_fixes": [f["id"] for f in applied],
        "points_gained": bonus,
        "areas": [
            {"id": k, "label": AREA_LABELS[k], "value": areas[k]} for k in AREA_LABELS
        ],
        "fixes": list(FIX_CATALOG),
    }