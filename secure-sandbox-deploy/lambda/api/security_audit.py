"""Persist and query security events (DynamoDB) and CloudWatch summaries."""

from __future__ import annotations

import math
import os
import re
import time
import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError

_DDB = boto3.client("dynamodb")
_CW = boto3.client("cloudwatch")

USERNAME_RE = re.compile(r"^[a-zA-Z0-9@._\-]{1,128}$")

SEVERITY_WEIGHTS: dict[str, int] = {
    "critical": 12,
    "high": 6,
    "medium": 3,
    "low": 1,
    "info": 0,
}

RATE_LIMIT_PER_MINUTE = int(os.environ.get("API_RATE_LIMIT_PER_MINUTE", "120"))


def _table_name() -> str | None:
    name = os.environ.get("SECURITY_EVENTS_TABLE", "").strip()
    return name or None


def _now() -> datetime:
    return datetime.now(timezone.utc)


def record_event(
    event_type: str,
    severity: str,
    *,
    username: str | None = None,
    detail: str | None = None,
    ip: str | None = None,
    meta: dict[str, Any] | None = None,
) -> None:
    table = _table_name()
    if not table:
        return
    ts = _now()
    sk = f"{int(ts.timestamp() * 1000):013d}#{uuid.uuid4().hex[:8]}"
    ttl_days = int(os.environ.get("SECURITY_EVENTS_TTL_DAYS", "90"))
    item: dict[str, Any] = {
        "pk": {"S": "EVENT"},
        "sk": {"S": sk},
        "event_type": {"S": event_type[:64]},
        "severity": {"S": severity[:16]},
        "ts": {"S": ts.isoformat()},
        "ttl": {"N": str(int(ts.timestamp()) + ttl_days * 86400)},
    }
    if username:
        safe = username.strip()[:128]
        if USERNAME_RE.match(safe):
            item["username"] = {"S": safe}
    if detail:
        item["detail"] = {"S": detail[:500]}
    if ip:
        item["ip"] = {"S": ip[:45]}
    if meta:
        item["meta"] = {"S": str(meta)[:1000]}
    try:
        _DDB.put_item(TableName=table, Item=item)
    except (ClientError, BotoCoreError):
        return


def list_events(
    *,
    since: datetime | None = None,
    until: datetime | None = None,
    severity: str | None = None,
    event_type: str | None = None,
    q: str | None = None,
    username: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    table = _table_name()
    if not table:
        return []
    limit = max(1, min(limit, 500))
    since = since or (_now() - timedelta(days=7))
    until = until or _now()
    items: list[dict[str, Any]] = []
    try:
        resp = _DDB.query(
            TableName=table,
            KeyConditionExpression="pk = :pk AND sk >= :sk",
            ExpressionAttributeValues={
                ":pk": {"S": "EVENT"},
                ":sk": {"S": f"{int(since.timestamp() * 1000):013d}#"},
            },
            ScanIndexForward=False,
            Limit=limit * 3,
        )
    except (ClientError, BotoCoreError):
        return []

    needle = (q or "").lower().strip()

    for raw in resp.get("Items") or []:
        row = _deserialize(raw)
        ts_raw = row.get("ts", "")
        try:
            ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        except ValueError:
            continue
        if ts < since or ts > until:
            continue
        if severity and row.get("severity", "").lower() != severity.lower():
            continue
        if event_type and row.get("event_type") != event_type:
            continue
        if username and row.get("username") != username:
            continue
        if needle:
            blob = " ".join(
                str(row.get(k, "")) for k in ("event_type", "severity", "detail", "username")
            ).lower()
            if needle not in blob:
                continue
        items.append(row)
        if len(items) >= limit:
            break
    return items


def aggregate_events(events: list[dict[str, Any]]) -> dict[str, Any]:
    by_day: Counter[str] = Counter()
    by_severity: Counter[str] = Counter()
    by_type: Counter[str] = Counter()
    logins_ok = 0
    logins_fail = 0
    suspicious = 0
    blocked = 0

    for ev in events:
        ts = ev.get("ts", "")[:10]
        if ts:
            by_day[ts] += 1
        sev = (ev.get("severity") or "info").lower()
        by_severity[sev] += 1
        et = ev.get("event_type") or "unknown"
        by_type[et] += 1
        if et == "login_success":
            logins_ok += 1
        elif et in {"login_failure", "auth_failure"}:
            logins_fail += 1
        elif et in {"origin_forbidden", "admin_denied", "suspicious_request", "csrf_rejected"}:
            suspicious += 1
        if et in {"origin_forbidden", "rate_limited", "waf_blocked"}:
            blocked += 1

    return {
        "total_events": len(events),
        "successful_logins": logins_ok,
        "failed_logins": logins_fail,
        "suspicious_activities": suspicious,
        "blocked_requests": blocked,
        "events_by_day": [{"date": d, "count": c} for d, c in sorted(by_day.items())],
        "severity_distribution": dict(by_severity),
        "top_event_types": [
            {"event_type": k, "count": v} for k, v in by_type.most_common(10)
        ],
    }


def cloudwatch_summary() -> dict[str, Any]:
    api_id = os.environ.get("API_GATEWAY_ID", "").strip()
    lambda_name = os.environ.get("LAMBDA_FUNCTION_NAME", "").strip()
    waf_acl = os.environ.get("WAF_WEB_ACL_NAME", "").strip()
    end = _now()
    start = end - timedelta(days=7)
    period = 3600 * 6

    series: dict[str, list[dict[str, Any]]] = {
        "api_4xx": [],
        "api_5xx": [],
        "lambda_invocations": [],
        "waf_blocked": [],
    }

    def _pull(
        namespace: str,
        metric: str,
        dimensions: list[dict[str, str]],
        key: str,
    ) -> None:
        try:
            resp = _CW.get_metric_statistics(
                Namespace=namespace,
                MetricName=metric,
                Dimensions=dimensions,
                StartTime=start,
                EndTime=end,
                Period=period,
                Statistics=["Sum"],
            )
            pts = sorted(resp.get("Datapoints") or [], key=lambda d: d["Timestamp"])
            series[key] = [
                {"ts": p["Timestamp"].isoformat(), "value": int(p.get("Sum") or 0)} for p in pts
            ]
        except (ClientError, BotoCoreError):
            series[key] = []

    if api_id:
        dims = [{"Name": "ApiId", "Value": api_id}]
        _pull("AWS/ApiGateway", "4XXError", dims, "api_4xx")
        _pull("AWS/ApiGateway", "5XXError", dims, "api_5xx")
        _pull("AWS/ApiGateway", "Count", dims, "lambda_invocations")

    if lambda_name:
        _pull(
            "AWS/Lambda",
            "Invocations",
            [{"Name": "FunctionName", "Value": lambda_name}],
            "lambda_invocations",
        )

    if waf_acl:
        _pull(
            "AWS/WAFV2",
            "BlockedRequests",
            [
                {"Name": "WebACL", "Value": waf_acl},
                {"Name": "Region", "Value": "Global"},
                {"Name": "Rule", "Value": "ALL"},
            ],
            "waf_blocked",
        )

    blocked_sum = sum(p["value"] for p in series["waf_blocked"])
    unauthorized_sum = sum(p["value"] for p in series["api_4xx"])

    return {
        "api_traffic": series["lambda_invocations"],
        "unauthorized_api_requests_4xx": unauthorized_sum,
        "waf_blocked_total": blocked_sum,
        "metrics_series": series,
    }


def _deserialize(item: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in item.items():
        if "S" in v:
            out[k] = v["S"]
        elif "N" in v:
            try:
                out[k] = int(v["N"])
            except ValueError:
                out[k] = v["N"]
    return out


def compute_posture_score(
    findings: list[dict[str, Any]],
    *,
    asset_count: int | None = None,
) -> dict[str, Any]:
    """Weighted score from CSPM snapshot findings (0–100, higher is better).

    Uses log-scaled severity pressure so small labs (aws) and large enterprise
    snapshots both get distinguishable scores instead of collapsing to 0.
    """
    if not findings:
        return {
            "score": 100,
            "grade": "A",
            "penalty_points": 0,
            "critical": 0,
            "high": 0,
            "medium": 0,
            "low": 0,
        }
    counts: dict[str, int] = {}
    penalty = 0
    for row in findings:
        sev = str(row.get("severity") or "info").lower()
        counts[sev] = counts.get(sev, 0) + 1
        penalty += SEVERITY_WEIGHTS.get(sev, 0)
    n = len(findings)
    ch = counts.get("critical", 0) + counts.get("high", 0)
    med = counts.get("medium", 0)
    assets = asset_count if asset_count and asset_count > 0 else max(n, 1)
    density = n / assets
    risk_pts = (
        8 * math.log1p(ch)
        + 4 * math.log1p(med)
        + 2 * math.log1p(n)
        + 3 * math.log1p(max(0, density - 0.5))
    )
    score = max(0, min(100, round(100 - risk_pts)))
    details = [
        {
            "factor": "Critical & high findings",
            "impact": -round(8 * math.log1p(ch)),
            "detail": f"{ch} critical/high findings",
        },
        {
            "factor": "Medium findings",
            "impact": -round(4 * math.log1p(med)),
            "detail": f"{med} medium findings",
        },
        {
            "factor": "Total open findings",
            "impact": -round(2 * math.log1p(n)),
            "detail": f"{n} findings",
        },
        {
            "factor": "Finding density per asset",
            "impact": -round(3 * math.log1p(max(0, density - 0.5))),
            "detail": f"{density:.2f} findings per asset ({assets} assets)",
        },
    ]
    grade = (
        "A"
        if score >= 90
        else "B"
        if score >= 75
        else "C"
        if score >= 60
        else "D"
        if score >= 40
        else "F"
    )
    return {
        "score": score,
        "grade": grade,
        "penalty_points": penalty,
        "critical": counts.get("critical", 0),
        "high": counts.get("high", 0),
        "medium": counts.get("medium", 0),
        "low": counts.get("low", 0),
        "breakdown": details,
    }


def controls_catalog() -> list[dict[str, Any]]:
    """Runtime security controls (from deployed env + AWS wiring)."""
    origin = bool(os.environ.get("ORIGIN_VERIFY_SECRET"))
    audit = bool(_table_name())
    waf = os.environ.get("WAF_ENABLED", "").lower() in {"1", "true", "yes"}
    geo = os.environ.get("GEO_RESTRICTION_ENABLED", "").lower() in {"1", "true", "yes"}

    def item(
        cid: str,
        name: str,
        status: str,
        detail: str,
        *,
        frameworks: list[str] | None = None,
        owner: str = "platform",
    ) -> dict[str, Any]:
        return {
            "id": cid,
            "name": name,
            "status": status,
            "detail": detail,
            "frameworks": frameworks or [],
            "owner": owner,
        }

    adv = os.environ.get("COGNITO_ADVANCED_SECURITY", "").lower() in {"1", "true", "audit"}
    rows = [
        item(
            "password_hashing",
            "Password hashing (Cognito)",
            "active",
            "Passwords hashed by AWS Cognito (never stored in this app; not MD5/SHA-1).",
        ),
        item(
            "login_lockout",
            "Login lockout & rate limits",
            "active",
            "Cognito lockout + SPA backoff + API Gateway throttle + per-user velocity.",
        ),
        item(
            "mfa",
            "Two-factor authentication (TOTP)",
            "active",
            "Optional MFA in Cognito user pool; enroll in AWS console or hosted UI.",
        ),
        item(
            "csrf",
            "CSRF tokens on writes",
            "active" if origin else "inactive",
            "HMAC CSRF header required on POST/PUT/PATCH/DELETE API calls.",
            frameworks=["NIST AC-3", "SOC2 CC6.1"],
        ),
        item(
            "step_up",
            "Step-up for admin fixture switch",
            "active",
            "POST /admin/active-fixture requires fresh Cognito auth_time (5 minutes).",
            frameworks=["NIST IA-2", "SOC2 CC6.1"],
        ),
        item(
            "honeytokens",
            "Honeytoken decoys",
            "active",
            "Decoy finding IDs and usernames emit critical honeytoken_access audit events.",
            frameworks=["NIST SI-4", "SOC2 CC7.2"],
        ),
        item(
            "control_health",
            "Continuous control health checks",
            "active",
            "GET /security/control-health runs synthetic checks (CSRF, origin, audit, WAF).",
            frameworks=["NIST AU-6", "SOC2 CC7.1"],
        ),
        item(
            "session_rotation",
            "Session / token rotation",
            "active",
            "New Cognito tokens on login; CSRF re-minted hourly; GlobalSignOut on logout.",
        ),
        item(
            "parameterized_data",
            "Parameterized data access",
            "active",
            "Cloud API is read-only snapshots; SQL lab uses bound SQLite SELECT only.",
        ),
        item(
            "xss_csp",
            "XSS mitigation (CSP + React)",
            "active",
            "CloudFront CSP, React escaping, query param HTML rejected.",
        ),
        item(
            "secrets_env",
            "Secrets in env / tfvars",
            "active",
            "Keys in terraform.tfvars & Lambda env; .env gitignored; scan_secrets in CI.",
        ),
        item(
            "no_debug_prod",
            "Production error handling",
            "active",
            "API returns generic internal error; no stack traces to clients.",
        ),
        item("cognito_jwt", "Cognito JWT on API", "active", "Every route requires a valid ID token."),
        item(
            "origin_verify",
            "CloudFront origin secret",
            "active" if origin else "inactive",
            "Blocks direct API Gateway access without the edge header.",
        ),
        item(
            "private_s3",
            "Private S3 origins",
            "active",
            "UI and snapshot data served only via CloudFront OAC.",
        ),
        item(
            "audit_log",
            "Security audit store",
            "active" if audit else "inactive",
            "Sign-ins and policy events in DynamoDB with TTL.",
        ),
        item(
            "api_throttle",
            "API Gateway throttling",
            "active",
            "Stage default burst/rate limits apply at the edge.",
        ),
        item(
            "waf",
            "AWS WAF on CloudFront",
            "active" if waf else "disabled",
            "Managed rules and rate limits when enabled in terraform.tfvars.",
        ),
        item(
            "geo",
            "Geo restriction",
            "active" if geo else "optional",
            "CloudFront geo allow-list when configured.",
        ),
        item(
            "rate_anomaly",
            "Per-user API velocity check",
            "active" if audit else "inactive",
            f"Flags users above {RATE_LIMIT_PER_MINUTE} requests/minute.",
        ),
        item(
            "readonly_api",
            "Read-only data plane",
            "active",
            "Lambda serves synthetic snapshots only; admin POST is fixture switch.",
        ),
        item(
            "cognito_advanced",
            "Cognito risky-login (Advanced Security)",
            "active" if adv else "optional",
            "Enable enable_cognito_advanced_security in terraform.tfvars for AUDIT mode.",
        ),
        item(
            "uploads",
            "File uploads",
            "active",
            "No upload endpoints; attack surface not exposed.",
        ),
        item(
            "db_files",
            "Database files in git",
            "active",
            "*.db / sqlite gitignored; cloud uses S3 + DynamoDB only.",
        ),
    ]
    active_n = sum(1 for r in rows if r["status"] == "active")
    return rows  # caller adds summary


def current_rate_count(subject: str) -> int:
    table = _table_name()
    if not table or not subject:
        return 0
    bucket = _now().strftime("%Y%m%d%H%M")
    try:
        resp = _DDB.get_item(
            TableName=table,
            Key={"pk": {"S": f"RATE#{subject[:64]}"}, "sk": {"S": bucket}},
        )
        item = resp.get("Item") or {}
        return int(item.get("request_count", {}).get("N", "0"))
    except (ClientError, BotoCoreError, ValueError):
        return 0


def track_api_velocity(*, subject: str, username: str | None, ip: str | None) -> bool:
    """Increment per-minute counter; return True if threshold exceeded (log once per minute)."""
    table = _table_name()
    if not table or not subject:
        return False
    bucket = _now().strftime("%Y%m%d%H%M")
    ttl = int(time.time()) + 7200
    try:
        resp = _DDB.update_item(
            TableName=table,
            Key={"pk": {"S": f"RATE#{subject[:64]}"}, "sk": {"S": bucket}},
            UpdateExpression="ADD request_count :inc SET #ttl = :ttl",
            ExpressionAttributeNames={"#ttl": "ttl"},
            ExpressionAttributeValues={
                ":inc": {"N": "1"},
                ":ttl": {"N": str(ttl)},
            },
            ReturnValues="UPDATED_NEW",
        )
        count = int((resp.get("Attributes") or {}).get("request_count", {}).get("N", "0"))
    except (ClientError, BotoCoreError):
        return False
    if count == RATE_LIMIT_PER_MINUTE + 1:
        record_event(
            "suspicious_request",
            "high",
            username=username,
            ip=ip,
            detail=f"API velocity exceeded {RATE_LIMIT_PER_MINUTE}/min",
        )
        return True
    return count > RATE_LIMIT_PER_MINUTE


def parse_since_qs(raw: str | None, *, default_days: int = 7) -> datetime:
    if not raw:
        return _now() - timedelta(days=default_days)
    s = raw.strip()
    if s.endswith("d") and s[:-1].isdigit():
        return _now() - timedelta(days=int(s[:-1]))
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return _now() - timedelta(days=default_days)