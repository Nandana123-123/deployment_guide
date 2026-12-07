"""Read-only CSPM demo API for API Gateway HTTP API v2."""

from __future__ import annotations

import json
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import parse_qs

import boto3

from graph_lib import neighborhood
from learn_cloud import (
    enrich_finding_path,
    learn_cypher_templates,
    learn_inventory,
    learn_inventory_fixtures,
    learn_postgres_sample,
    learn_postgres_schema,
    learn_sql_templates,
    learn_stats_from_snapshot,
    run_cypher_lab,
    run_sql_lab,
)
from authz_matrix import match_policy, role_allows
from control_health import control_health_checks
from controls_manifest import attach_rollout
from heartbeat_store import evidence_payload, get_heartbeat_cells, record_heartbeat
from posture_history import get_posture_history, record_daily_posture
from security_digest import weekly_digest
from security_identities import list_identities
from security_simulate import simulate
from csrf import mint_token, verify_token
from honeypot import is_honey_fingerprint, is_honey_username, record_honey_access
from input_guard import sanitize_query_string
from step_up import auth_time_fresh
from security_audit import (
    aggregate_events,
    cloudwatch_summary,
    compute_posture_score,
    controls_catalog,
    current_rate_count,
    list_events,
    parse_since_qs,
    record_event,
    track_api_velocity,
)
from triage_store import TRIAGE_STATUSES, load_triage, save_triage

LOG = logging.getLogger()
LOG.setLevel(os.environ.get("LOG_LEVEL", "INFO"))

_SNAPSHOTS: dict[str, dict[str, Any]] = {}
_ACTIVE_DEFAULT: str | None = None
_S3 = boto3.client("s3")
ALLOWED_FIXTURES = frozenset({"aws", "enterprise"})
ADMIN_GROUP = "admin"
VIEWER_GROUP = "viewer"

UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.I,
)
FP_RE = re.compile(r"^[a-z0-9:\-]{8,128}$", re.I)
GRAPH_NEIGHBORHOOD_RE = re.compile(r"^/graph/nodes/(?P<node_id>.+)/neighborhood$")
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
MAX_BODY_BYTES = 16_384
_CURRENT_REQUEST: dict[str, Any] | None = None


def _snapshot_key(fixture_id: str) -> str:
    prefix = os.environ.get("SNAPSHOTS_PREFIX", "api/snapshots").rstrip("/")
    return f"{prefix}/{fixture_id}.json"


def _load_snapshot(fixture_id: str) -> dict[str, Any]:
    if fixture_id not in ALLOWED_FIXTURES:
        raise ValueError("invalid fixture")
    if fixture_id in _SNAPSHOTS:
        return _SNAPSHOTS[fixture_id]
    bucket = os.environ["DATA_BUCKET"]
    obj = _S3.get_object(Bucket=bucket, Key=_snapshot_key(fixture_id))
    snap = json.loads(obj["Body"].read().decode("utf-8"))
    _SNAPSHOTS[fixture_id] = snap
    return snap


def _read_active_default() -> str:
    global _ACTIVE_DEFAULT  # noqa: PLW0603
    if _ACTIVE_DEFAULT is not None:
        return _ACTIVE_DEFAULT
    bucket = os.environ["DATA_BUCKET"]
    key = os.environ.get("ACTIVE_FIXTURE_KEY", "api/active_fixture.json")
    try:
        obj = _S3.get_object(Bucket=bucket, Key=key)
        data = json.loads(obj["Body"].read().decode("utf-8"))
        fid = str(data.get("fixture_id", "aws"))
        _ACTIVE_DEFAULT = fid if fid in ALLOWED_FIXTURES else "aws"
    except Exception:  # noqa: BLE001
        _ACTIVE_DEFAULT = "aws"
    return _ACTIVE_DEFAULT


def _write_active_default(fixture_id: str) -> None:
    global _ACTIVE_DEFAULT  # noqa: PLW0603
    if fixture_id not in ALLOWED_FIXTURES:
        raise ValueError("invalid fixture")
    bucket = os.environ["DATA_BUCKET"]
    key = os.environ.get("ACTIVE_FIXTURE_KEY", "api/active_fixture.json")
    body = json.dumps({"fixture_id": fixture_id})
    _S3.put_object(Bucket=bucket, Key=key, Body=body.encode("utf-8"), ServerSideEncryption="AES256")
    _ACTIVE_DEFAULT = fixture_id
    _SNAPSHOTS.clear()


def _jwt_claims(event: dict[str, Any]) -> dict[str, Any]:
    auth = (event.get("requestContext") or {}).get("authorizer") or {}
    claims = {}
    if isinstance(auth.get("jwt"), dict):
        claims.update(auth["jwt"].get("claims") or {})
    if isinstance(auth.get("claims"), dict):
        claims.update(auth.get("claims") or {})
    return claims


def _groups(event: dict[str, Any]) -> set[str]:
    """Parse cognito:groups from API Gateway JWT claims (string, JSON array, or list)."""
    claims = _jwt_claims(event)
    raw = claims.get("cognito:groups")
    if raw is None:
        return set()

    def _normalize(items: list[object]) -> set[str]:
        out: set[str] = set()
        for item in items:
            name = str(item).strip().strip("\"'")
            if name:
                out.add(name)
        return out

    if isinstance(raw, list):
        return _normalize(raw)

    if isinstance(raw, str):
        s = raw.strip()
        if not s:
            return set()
        # HTTP API JWT authorizer often sends one group as "[admin]" instead of admin.
        if s.startswith("["):
            try:
                parsed = json.loads(s)
                if isinstance(parsed, list):
                    return _normalize(parsed)
            except json.JSONDecodeError:
                inner = s.strip("[]")
                if inner:
                    return {p.strip().strip("\"'") for p in inner.split(",") if p.strip()}
        return {s.strip("[]\"' ")}

    return set()


def _is_admin(event: dict[str, Any]) -> bool:
    """Admin only via Cognito group `admin` or ADMIN_USERNAMES env. Default is viewer."""
    claims = _jwt_claims(event)
    uname = str(claims.get("cognito:username") or claims.get("username") or "").strip().lower()
    allow = {
        u.strip().lower()
        for u in os.environ.get("ADMIN_USERNAMES", "").split(",")
        if u.strip()
    }
    if uname and uname in allow:
        return True
    return ADMIN_GROUP in _groups(event)


def _resolve_fixture_id(event: dict[str, Any], qs: dict[str, list[str]]) -> str:
    param = _str_param(qs, "fixture")
    if param:
        if param not in ALLOWED_FIXTURES:
            raise ValueError("invalid fixture")
        return param
    return _read_active_default()


def _body_json(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        import base64

        raw = base64.b64decode(raw).decode("utf-8")
    if not raw:
        return {}
    return json.loads(raw)


def _request_id(event: dict[str, Any] | None = None) -> str:
    ctx = event or _CURRENT_REQUEST or {}
    return str((ctx.get("requestContext") or {}).get("requestId") or "")


def _response(status: int, body: Any, *, extra_headers: dict[str, str] | None = None) -> dict[str, Any]:
    headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store, no-cache, private",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
    }
    rid = _request_id()
    if rid:
        headers["X-Request-Id"] = rid
    if extra_headers:
        headers.update(extra_headers)
    if isinstance(body, dict) and rid and "request_id" not in body:
        body = {**body, "request_id": rid}
    return {
        "statusCode": status,
        "headers": headers,
        "body": json.dumps(body),
    }


def _error(status: int, message: str, *, code: str | None = None) -> dict[str, Any]:
    return _response(
        status,
        {"error": code or message, "message": message, "request_id": _request_id() or None},
    )


def _step_up_required() -> dict[str, Any]:
    return _response(
        401,
        {
            "error": "step_up_required",
            "message": "Re-authenticate with your password to perform this action.",
            "request_id": _request_id() or None,
        },
    )


def _qs(event: dict[str, Any]) -> dict[str, list[str]]:
    raw = event.get("rawQueryString") or ""
    return parse_qs(raw, keep_blank_values=False)


def _int_param(qs: dict[str, list[str]], name: str, default: int, *, lo: int, hi: int) -> int:
    if name not in qs or not qs[name][0]:
        return default
    try:
        value = int(qs[name][0])
    except ValueError as exc:
        raise ValueError(f"invalid {name}") from exc
    return max(lo, min(hi, value))


def _str_param(qs: dict[str, list[str]], name: str, *, max_len: int = 200) -> str | None:
    if name not in qs or not qs[name][0]:
        return None
    val = sanitize_query_string(qs[name][0], max_len=max_len)
    return val or None


def _csrf_header(event: dict[str, Any]) -> str | None:
    headers = event.get("headers") or {}
    return headers.get("x-csrf-token") or headers.get("X-CSRF-Token")


def _require_csrf(event: dict[str, Any], subject: str) -> dict[str, Any] | None:
    if not verify_token(subject, _csrf_header(event)):
        record_event(
            "csrf_rejected",
            "medium",
            detail="Missing or invalid CSRF token on state-changing request",
            ip=(event.get("requestContext") or {}).get("http", {}).get("sourceIp"),
        )
        return _error(403, "csrf validation failed")
    return None


def _bool_param(qs: dict[str, list[str]], name: str) -> bool | None:
    if name not in qs or not qs[name][0]:
        return None
    raw = qs[name][0].lower()
    if raw in {"true", "1", "yes"}:
        return True
    if raw in {"false", "0", "no"}:
        return False
    raise ValueError(f"invalid {name}")


def _path(event: dict[str, Any]) -> str:
    return event.get("rawPath") or event.get("path") or "/"


def _origin_verified(event: dict[str, Any]) -> bool:
    """Require CloudFront-injected secret so the API Gateway URL cannot be used directly."""
    secret = os.environ.get("ORIGIN_VERIFY_SECRET")
    if not secret:
        return False
    headers = event.get("headers") or {}
    # HTTP API lowercases header names.
    return headers.get("x-origin-verify") == secret


def _log_request(event: dict[str, Any], status: int) -> None:
    claims = _jwt_claims(event)
    sub = claims.get("sub", "unknown")
    LOG.info(
        "request",
        extra={
            "sub": sub,
            "route": _path(event),
            "status": status,
            "requestId": (event.get("requestContext") or {}).get("requestId"),
        },
    )


def _filter_assets(assets: list[dict], qs: dict[str, list[str]]) -> list[dict]:
    q = _str_param(qs, "q")
    cloud = _str_param(qs, "cloud")
    resource_type = _str_param(qs, "resource_type")
    internet = _bool_param(qs, "internet_exposed")
    out = assets
    if q:
        needle = q.lower()
        out = [
            a
            for a in out
            if needle in (a.get("display_name") or "").lower()
            or needle in (a.get("canonical_key") or "").lower()
        ]
    if cloud:
        out = [a for a in out if (a.get("cloud") or "").lower() == cloud.lower()]
    if resource_type:
        out = [a for a in out if (a.get("resource_type") or "").lower() == resource_type.lower()]
    if internet is not None:
        out = [a for a in out if bool(a.get("is_internet_exposed")) == internet]
    return out


def _paginate(items: list[Any], limit: int, offset: int) -> dict[str, Any]:
    total = len(items)
    page = items[offset : offset + limit]
    return {"items": page, "total": total, "limit": limit, "offset": offset}


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    global _CURRENT_REQUEST  # noqa: PLW0603
    try:
        _CURRENT_REQUEST = event
        method = (event.get("requestContext") or {}).get("http", {}).get("method", "GET")
        if method == "OPTIONS":
            return {"statusCode": 204, "headers": {}, "body": ""}

        if not _origin_verified(event):
            record_event(
                "origin_forbidden",
                "high",
                detail="Missing or invalid CloudFront origin verification header",
                ip=(event.get("requestContext") or {}).get("http", {}).get("sourceIp"),
            )
            resp = _error(403, "forbidden")
            _log_request(event, 403)
            return resp

        path = _path(event)
        qs = _qs(event)
        claims = _jwt_claims(event)
        sub = str(claims.get("sub") or "unknown")
        username = claims.get("cognito:username") or claims.get("username")
        client_ip = (event.get("requestContext") or {}).get("http", {}).get("sourceIp")
        authenticated = sub != "unknown"
        is_admin = _is_admin(event) if authenticated else False

        policy = match_policy(method, path)
        if policy and path != "/health":
            if not role_allows(policy, is_admin=is_admin, authenticated=authenticated):
                resp = _error(403, "forbidden")
                _log_request(event, 403)
                return resp

        if method in {"POST", "PUT", "PATCH", "DELETE"}:
            raw_body = event.get("body") or ""
            if len(raw_body) > MAX_BODY_BYTES:
                resp = _error(413, "payload too large")
                _log_request(event, 413)
                return resp

        if is_honey_username(str(username) if username else None):
            record_honey_access(
                record_event,
                kind="username",
                username=str(username),
                ip=client_ip,
                detail="Authenticated session used decoy username",
            )

        if path not in {"/health"} and sub != "unknown":
            track_api_velocity(subject=sub, username=str(username) if username else None, ip=client_ip)

        if method in {"POST", "PUT", "PATCH", "DELETE"}:
            csrf_fail = _require_csrf(event, sub)
            if csrf_fail is not None:
                _log_request(event, 403)
                return csrf_fail

        if path == "/security/csrf":
            token = mint_token(sub)
            resp = _response(
                200,
                {"token": token, "usage": "Send header X-CSRF-Token on all POST/PUT/PATCH/DELETE requests."},
            )
            _log_request(event, 200)
            return resp

        if path == "/me":
            claims = _jwt_claims(event)
            groups = sorted(_groups(event))
            role = "admin" if _is_admin(event) else "viewer"
            resp = _response(
                200,
                {
                    "username": claims.get("cognito:username") or claims.get("username"),
                    "groups": groups,
                    "role": role,
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/fixtures":
            bucket = os.environ["DATA_BUCKET"]
            try:
                obj = _S3.get_object(Bucket=bucket, Key="api/manifest.json")
                manifest = json.loads(obj["Body"].read().decode("utf-8"))
            except Exception:  # noqa: BLE001
                manifest = {"fixtures": [{"id": "aws"}], "default_fixture": "aws"}
            manifest["active_fixture"] = _read_active_default()
            resp = _response(200, manifest)
            _log_request(event, 200)
            return resp

        if path == "/admin/active-fixture" and method == "POST":
            if not is_admin:
                record_event(
                    "admin_denied",
                    "medium",
                    username=str(username) if username else None,
                    ip=client_ip,
                    detail="Non-admin attempted fixture switch",
                )
                resp = _error(403, "admin required")
                _log_request(event, 403)
                return resp
            if not auth_time_fresh(claims):
                resp = _step_up_required()
                _log_request(event, 401)
                return resp
            payload = _body_json(event)
            fid = str(payload.get("fixture_id", "")).strip()
            if fid not in ALLOWED_FIXTURES:
                return _error(400, "invalid fixture_id")
            _write_active_default(fid)
            snap = _load_snapshot(fid)
            findings = snap.get("findings") or []
            nodes = snap.get("graph_nodes") or []
            edges = snap.get("graph_edges") or []
            claims = _jwt_claims(event)
            record_event(
                "fixture_switch",
                "medium",
                username=claims.get("cognito:username") or claims.get("username"),
                detail=f"Active fixture set to {fid}",
            )
            resp = _response(
                200,
                {
                    "fixture_id": fid,
                    "ok": True,
                    "assets": len(snap.get("assets") or []),
                    "misconfig_findings": sum(1 for f in findings if f.get("source") == "cspm"),
                    "combo_findings": sum(1 for f in findings if f.get("source") == "toxic-combo"),
                    "nodes": len(nodes),
                    "edges": len(edges),
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/security/overview":
            is_admin = _is_admin(event)
            since = parse_since_qs(_str_param(qs, "since"))
            events = list_events(since=since, limit=500) if is_admin else []
            agg = (
                aggregate_events(events)
                if is_admin
                else {
                    "total_events": 0,
                    "successful_logins": 0,
                    "failed_logins": 0,
                    "suspicious_activities": 0,
                    "blocked_requests": 0,
                    "events_by_day": [],
                    "severity_distribution": {},
                    "top_event_types": [],
                }
            )
            cw = cloudwatch_summary()
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            findings = snap.get("findings") or []
            asset_n = len(snap.get("assets") or [])
            vuln_by_sev: dict[str, int] = {}
            for f in findings:
                sev = str(f.get("severity") or "info").lower()
                vuln_by_sev[sev] = vuln_by_sev.get(sev, 0) + 1
            blocked = agg["blocked_requests"] + int(cw.get("waf_blocked_total") or 0)
            posture = compute_posture_score(findings, asset_count=asset_n)
            record_daily_posture(fixture_id, int(posture["score"]), str(posture["grade"]))
            sim = simulate(int(posture["score"]), [])
            posture["area_scores"] = sim["areas"]
            controls = controls_catalog()
            controls_active = sum(1 for c in controls if c["status"] == "active")
            resp = _response(
                200,
                {
                    "status": "protected",
                    "aggregates": {
                        **agg,
                        "blocked_requests": blocked,
                        "detected_vulnerabilities": len(findings),
                        "vulnerabilities_by_severity": vuln_by_sev,
                        "unauthorized_api_4xx": cw.get("unauthorized_api_requests_4xx", 0),
                    },
                    "posture": posture,
                    "controls_summary": {
                        "active": controls_active,
                        "total": len(controls),
                    },
                    "metrics": cw,
                    "role": "admin" if is_admin else "viewer",
                    "active_fixture": fixture_id,
                    "asset_count": asset_n,
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/security/controls":
            controls = attach_rollout(controls_catalog())
            resp = _response(
                200,
                {
                    "controls": controls,
                    "active_count": sum(1 for c in controls if c["status"] == "active"),
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                },
            )
            _log_request(event, 200)
            return resp

        if path.startswith("/security/controls/") and path.endswith("/evidence"):
            cid = path.removeprefix("/security/controls/").removesuffix("/evidence")
            health = control_health_checks()
            checks = health.get("checks") or []
            payload = evidence_payload(checks)
            payload["control_id"] = cid
            resp = _response(200, payload)
            _log_request(event, 200)
            return resp

        if path == "/security/control-health":
            payload = control_health_checks()
            record_heartbeat(str(payload.get("status") or "pass"))
            resp = _response(200, payload)
            _log_request(event, 200)
            return resp

        if path == "/security/heartbeat":
            resp = _response(200, {"cells": get_heartbeat_cells(), "interval_minutes": 5})
            _log_request(event, 200)
            return resp

        if path == "/security/posture-history":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            findings = snap.get("findings") or []
            posture = compute_posture_score(findings, asset_count=len(snap.get("assets") or []))
            history = get_posture_history(fixture_id, current_score=int(posture["score"]))
            resp = _response(200, {"fixture_id": fixture_id, "series": history})
            _log_request(event, 200)
            return resp

        if path == "/security/simulate" and method == "POST":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            findings = snap.get("findings") or []
            posture = compute_posture_score(findings, asset_count=len(snap.get("assets") or []))
            payload = _body_json(event)
            fix_ids = payload.get("fix_ids") or payload.get("fixes") or []
            if not isinstance(fix_ids, list):
                return _error(400, "fix_ids must be an array")
            fix_ids = [str(x) for x in fix_ids][:20]
            body = simulate(int(posture["score"]), fix_ids)
            body["fixture_id"] = fixture_id
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        if path == "/security/identities":
            resp = _response(200, {"items": list_identities()})
            _log_request(event, 200)
            return resp

        if path == "/security/digest":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            findings = snap.get("findings") or []
            posture = compute_posture_score(findings, asset_count=len(snap.get("assets") or []))
            digest = weekly_digest(fixture_id, current_score=int(posture["score"]), finding_count=len(findings))
            resp = _response(200, digest)
            _log_request(event, 200)
            return resp

        if path == "/security/alerts":
            since = parse_since_qs(_str_param(qs, "since") or "7d")
            limit = _int_param(qs, "limit", 30, lo=1, hi=100)
            events = list_events(since=since, limit=500)
            alert_types = {
                "honeytoken_access",
                "csrf_rejected",
                "origin_forbidden",
                "fixture_switch",
                "admin_denied",
                "suspicious_request",
            }
            items = [e for e in events if e.get("event_type") in alert_types][:limit]
            resp = _response(
                200,
                {
                    "items": items,
                    "total": len(items),
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/security/usage":
            limit = int(os.environ.get("API_RATE_LIMIT_PER_MINUTE", "120"))
            used = current_rate_count(sub)
            resp = _response(
                200,
                {
                    "requests_this_minute": used,
                    "limit_per_minute": limit,
                    "window": "rolling_1_minute",
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/security/my-activity":
            since = parse_since_qs(_str_param(qs, "since"), default_days=30)
            uname = str(username) if username else ""
            items = list_events(since=since, username=uname, limit=25) if uname else []
            resp = _response(
                200,
                {
                    "username": uname,
                    "items": items,
                    "total": len(items),
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/security/session-established" and method == "POST":
            claims = _jwt_claims(event)
            username = claims.get("cognito:username") or claims.get("username")
            record_event(
                "login_success",
                "info",
                username=str(username) if username else None,
                detail="User session established after Cognito sign-in",
                ip=(event.get("requestContext") or {}).get("http", {}).get("sourceIp"),
            )
            resp = _response(200, {"ok": True})
            _log_request(event, 200)
            return resp

        if path == "/security/events":
            if not _is_admin(event):
                record_event(
                    "admin_denied",
                    "low",
                    username=str(username) if username else None,
                    ip=client_ip,
                    detail="Viewer requested full security event log",
                )
                resp = _error(403, "admin required")
                _log_request(event, 403)
                return resp
            since = parse_since_qs(_str_param(qs, "since"))
            limit = _int_param(qs, "limit", 50, lo=1, hi=200)
            severity = _str_param(qs, "severity")
            event_type = _str_param(qs, "event_type")
            q = _str_param(qs, "q", max_len=100)
            events = list_events(
                since=since,
                severity=severity,
                event_type=event_type,
                q=q,
                limit=limit,
            )
            resp = _response(200, {"items": events, "total": len(events)})
            _log_request(event, 200)
            return resp

        if path == "/learn/inventory/fixtures":
            resp = _response(200, learn_inventory_fixtures())
            _log_request(event, 200)
            return resp

        if path == "/learn/inventory":
            fixture = (_str_param(qs, "fixture") or "aws").lower()
            preview_limit = _int_param(qs, "preview_limit", 25, lo=5, hi=100)
            try:
                body = learn_inventory(fixture, preview_limit)
            except ValueError as exc:
                return _error(404, str(exc))
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        if path == "/learn/stats":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            resp = _response(200, learn_stats_from_snapshot(snap))
            _log_request(event, 200)
            return resp

        if path == "/learn/postgres/schema":
            resp = _response(200, learn_postgres_schema())
            _log_request(event, 200)
            return resp

        if path == "/learn/postgres/sample":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            table = _str_param(qs, "table") or ""
            limit = _int_param(qs, "limit", 10, lo=1, hi=50)
            try:
                body = learn_postgres_sample(snap, table, limit)
            except ValueError as exc:
                return _error(400, str(exc))
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        if path == "/learn/sql/templates":
            resp = _response(200, learn_sql_templates())
            _log_request(event, 200)
            return resp

        if path == "/learn/cypher/templates":
            resp = _response(200, learn_cypher_templates())
            _log_request(event, 200)
            return resp

        if path == "/learn/sql" and method == "POST":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            payload = _body_json(event)
            try:
                body = run_sql_lab(snap, str(payload.get("sql", "")))
            except ValueError as exc:
                return _error(400, str(exc))
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        if path == "/learn/cypher" and method == "POST":
            fixture_id = _resolve_fixture_id(event, qs)
            snap = _load_snapshot(fixture_id)
            payload = _body_json(event)
            try:
                body = run_cypher_lab(snap, str(payload.get("cypher", "")))
            except ValueError as exc:
                return _error(400, str(exc))
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        fixture_id = _resolve_fixture_id(event, qs)
        snap = _load_snapshot(fixture_id)

        graph_match = GRAPH_NEIGHBORHOOD_RE.match(path)
        if graph_match:
            node_id = graph_match.group("node_id")
            if len(node_id) > 512:
                return _error(400, "invalid node id")
            depth = _int_param(qs, "depth", 2, lo=1, hi=3)
            nodes = snap.get("graph_nodes") or []
            edges = snap.get("graph_edges") or []
            hood = neighborhood(nodes, edges, node_id, depth)
            resp = _response(200, hood)
            _log_request(event, 200)
            return resp

        if path == "/health":
            body = {
                "status": "ok",
                "data": os.environ.get("SYNTHETIC_NOTICE", "synthetic"),
                "fixture": fixture_id,
            }
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        if path == "/assets/facets":
            resp = _response(200, snap["assets_facets"])
            _log_request(event, 200)
            return resp

        if path == "/assets":
            limit = _int_param(qs, "limit", 50, lo=1, hi=200)
            offset = _int_param(qs, "offset", 0, lo=0, hi=10_000)
            filtered = _filter_assets(snap["assets"], qs)
            resp = _response(200, _paginate(filtered, limit, offset))
            _log_request(event, 200)
            return resp

        if path.startswith("/assets/by-node/"):
            node_id = path.removeprefix("/assets/by-node/")
            if len(node_id) > 512:
                return _error(400, "invalid node id")
            for a in snap["assets"]:
                if a.get("graph_node_id") == node_id:
                    resp = _response(200, a)
                    _log_request(event, 200)
                    return resp
            return _error(404, "not found")

        if path.startswith("/assets/") and path.endswith("/json") and path.count("/") == 3:
            asset_id = path.split("/")[2]
            if not UUID_RE.match(asset_id):
                return _error(400, "invalid asset id")
            for a in snap["assets"]:
                if a.get("asset_id") == asset_id:
                    norm_block = snap.get("normalized_by_asset", {}).get(asset_id)
                    payload = {
                        "portal": a,
                        "normalized": {
                            "source": "fixture",
                            "trust_graph_node": norm_block,
                            "trust_graph_edges": (norm_block or {}).get("sample_edges") or [],
                        },
                        "raw_collector": {
                            "synthetic": True,
                            "message": "Cloud demo serves snapshot-backed inventory; raw shards are on Learn → Raw → normalized.",
                        },
                        "note": "Synthetic cloud snapshot — use Learn inventory for full raw/normalized JSON.",
                    }
                    resp = _response(200, payload)
                    _log_request(event, 200)
                    return resp
            return _error(404, "not found")

        if path.startswith("/assets/") and path.count("/") == 2:
            asset_id = path.split("/")[-1]
            if not UUID_RE.match(asset_id):
                return _error(400, "invalid asset id")
            for a in snap["assets"]:
                if a.get("asset_id") == asset_id:
                    payload = dict(a)
                    norm = snap.get("normalized_by_asset", {}).get(asset_id)
                    if norm:
                        payload["normalized"] = norm
                    resp = _response(200, payload)
                    _log_request(event, 200)
                    return resp
            return _error(404, "not found")

        if path == "/graph/schema":
            resp = _response(200, snap.get("graph_schema", {}))
            _log_request(event, 200)
            return resp

        if path == "/findings/facets":
            source = _str_param(qs, "source")
            findings = snap["findings"]
            if source:
                findings = [f for f in findings if f.get("source") == source]
            by_sev: dict[str, int] = {}
            by_rule: dict[str, int] = {}
            for f in findings:
                by_sev[f["severity"]] = by_sev.get(f["severity"], 0) + 1
                by_rule[f["rule_id"]] = by_rule.get(f["rule_id"], 0) + 1
            top = sorted(by_rule.items(), key=lambda x: (-x[1], x[0]))[:15]
            resp = _response(
                200,
                {
                    "total": len(findings),
                    "by_severity": by_sev,
                    "top_rules": [{"rule_id": r, "count": c} for r, c in top],
                },
            )
            _log_request(event, 200)
            return resp

        if path == "/findings":
            limit = _int_param(qs, "limit", 100, lo=1, hi=500)
            offset = _int_param(qs, "offset", 0, lo=0, hi=10_000)
            source = _str_param(qs, "source")
            severity = _str_param(qs, "severity")
            rule_id = _str_param(qs, "rule_id")
            q = _str_param(qs, "q")
            items = list(snap["findings"])
            if source:
                items = [f for f in items if f.get("source") == source]
            if severity:
                items = [f for f in items if f.get("severity") == severity.lower()]
            if rule_id:
                items = [f for f in items if f.get("rule_id") == rule_id]
            if q:
                needle = q.lower()
                items = [
                    f
                    for f in items
                    if needle in (f.get("title") or "").lower()
                    or needle in (f.get("rule_id") or "").lower()
                ]
            sort = (_str_param(qs, "sort") or "severity").lower()
            order = (_str_param(qs, "order") or "asc").lower()
            if sort == "severity":
                items.sort(
                    key=lambda f: (SEVERITY_ORDER.get(f.get("severity", ""), 99), (f.get("title") or "").lower()),
                    reverse=order == "desc",
                )
            elif sort == "title":
                items.sort(key=lambda f: (f.get("title") or "").lower(), reverse=order == "desc")
            else:
                items.sort(key=lambda f: (f.get("rule_id") or "").lower(), reverse=order == "desc")
            resp = _response(200, _paginate(items, limit, offset))
            _log_request(event, 200)
            return resp

        if path == "/findings/triage" and method == "GET":
            triage = load_triage(fixture_id)
            resp = _response(200, triage)
            _log_request(event, 200)
            return resp

        if path.startswith("/findings/triage/") and method == "POST":
            if not is_admin:
                resp = _error(403, "admin required")
                _log_request(event, 403)
                return resp
            fp = path.removeprefix("/findings/triage/").strip()
            if not FP_RE.match(fp) and not is_honey_fingerprint(fp):
                return _error(400, "invalid fingerprint")
            payload = _body_json(event)
            status = str(payload.get("status", "open")).lower()
            if status not in TRIAGE_STATUSES:
                return _error(400, "invalid status")
            triage = load_triage(fixture_id)
            items = dict(triage.get("items") or {})
            items[fp] = {
                "status": status,
                "note": str(payload.get("note") or "")[:500],
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "updated_by": str(username) if username else None,
            }
            saved = save_triage(fixture_id, items, username=str(username) if username else None)
            record_event(
                "finding_triage",
                "low",
                username=str(username) if username else None,
                detail=f"{fp} -> {status}",
            )
            resp = _response(200, saved)
            _log_request(event, 200)
            return resp

        if path.startswith("/findings/") and path.endswith("/path"):
            fp = path.removeprefix("/findings/").removesuffix("/path")
            if is_honey_fingerprint(fp):
                record_honey_access(
                    record_event,
                    kind="fingerprint",
                    username=str(username) if username else None,
                    ip=client_ip,
                    detail=fp,
                )
                resp = _error(404, "not found")
                _log_request(event, 404)
                return resp
            if not FP_RE.match(fp):
                return _error(400, "invalid fingerprint")
            paths = snap.get("finding_paths", {})
            if fp in paths:
                path_payload = paths[fp]
            else:
                finding = next((f for f in snap.get("findings") or [] if f.get("fingerprint") == fp), None)
                if not finding:
                    return _error(404, "not found")
                path_payload = {
                    "fingerprint": fp,
                    "nodes": [],
                    "path_edges": finding.get("path_edges") or [],
                }
            body = enrich_finding_path(snap, path_payload)
            resp = _response(200, body)
            _log_request(event, 200)
            return resp

        return _error(404, "not found")
    except ValueError as exc:
        return _error(400, str(exc))
    except Exception:  # noqa: BLE001
        LOG.exception("unhandled")
        return _error(500, "internal error")