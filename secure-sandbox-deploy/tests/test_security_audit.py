"""Unit tests for security audit helpers."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "lambda" / "api"
sys.path.insert(0, str(API_DIR))

from unittest.mock import MagicMock

sys.modules.setdefault("boto3", MagicMock())
sys.modules.setdefault("botocore", MagicMock())
exc = MagicMock()
exc.ClientError = Exception
exc.BotoCoreError = Exception
sys.modules.setdefault("botocore.exceptions", exc)

from handler import _groups  # noqa: E402
from security_audit import aggregate_events, compute_posture_score, parse_since_qs  # noqa: E402


def test_groups_parses_bracketed_admin_string():
    event = {
        "requestContext": {
            "authorizer": {
                "jwt": {
                    "claims": {"cognito:groups": "[admin]"},
                }
            }
        }
    }
    assert _groups(event) == {"admin"}


def test_groups_parses_json_array():
    event = {
        "requestContext": {
            "authorizer": {
                "jwt": {
                    "claims": {"cognito:groups": '["viewer"]'},
                }
            }
        }
    }
    assert _groups(event) == {"viewer"}


def test_aggregate_events_counts_logins():
    events = [
        {"ts": "2026-01-01T00:00:00+00:00", "event_type": "login_success", "severity": "info"},
        {"ts": "2026-01-01T01:00:00+00:00", "event_type": "origin_forbidden", "severity": "high"},
    ]
    agg = aggregate_events(events)
    assert agg["successful_logins"] == 1
    assert agg["blocked_requests"] == 1
    assert agg["total_events"] == 2


def test_posture_score_reflects_severity():
    findings = [{"severity": "critical"}, {"severity": "high"}, {"severity": "low"}]
    result = compute_posture_score(findings, asset_count=8)
    assert result["score"] < 100
    assert result["critical"] == 1


def test_posture_score_small_lab_beats_enterprise_density():
    aws_lab = [{"severity": "high"} for _ in range(3)] + [{"severity": "medium"} for _ in range(2)]
    enterprise = (
        [{"severity": "critical"} for _ in range(188)]
        + [{"severity": "high"} for _ in range(264)]
        + [{"severity": "medium"} for _ in range(28)]
    )
    aws_score = compute_posture_score(aws_lab, asset_count=8)["score"]
    ent_score = compute_posture_score(enterprise, asset_count=500)["score"]
    assert aws_score > ent_score
    assert ent_score > 0


def test_parse_since_qs_days_suffix():
    since = parse_since_qs("14d")
    assert (datetime.now(timezone.utc) - since).days >= 13