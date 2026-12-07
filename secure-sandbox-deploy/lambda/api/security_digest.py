"""Weekly security digest (synthetic + stored posture)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from posture_history import get_posture_history


def weekly_digest(fixture_id: str, *, current_score: int, finding_count: int) -> dict[str, Any]:
    history = get_posture_history(fixture_id, current_score=current_score, days=7)
    start = history[0]["score"] if history else current_score
    delta = current_score - start
    top_fixes = [
        {"id": "s3_public", "title": "Close public S3 bucket access", "points": 12},
        {"id": "iam_wildcard", "title": "Remove wildcard IAM on API role", "points": 10},
        {"id": "mfa_admin", "title": "Require MFA for admin group", "points": 8},
    ]
    return {
        "fixture_id": fixture_id,
        "score_delta": delta,
        "score_now": current_score,
        "score_week_ago": start,
        "open_findings": finding_count,
        "resolved_estimate": max(0, int(abs(delta) / 2)) if delta > 0 else 0,
        "top_fixes": top_fixes,
        "summary": (
            f"Posture moved {delta:+d} points over 7 days "
            f"({start} → {current_score}). {finding_count} findings still open."
        ),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }