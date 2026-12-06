"""Read-only CSPM demo API for API Gateway HTTP API v2."""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any
from urllib.parse import parse_qs

import boto3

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
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}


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
    return (event.get("requestContext") or {}).get("authorizer", {}).get("jwt", {}).get("claims", {})


def _groups(event: dict[str, Any]) -> set[str]:
    raw = _jwt_claims(event).get("cognito:groups")
    if raw is None:
        return set()
    if isinstance(raw, list):
        return {str(g) for g in raw}
    if isinstance(raw, str):
        return {raw} if raw else set()
    return set()


def _is_admin(event: dict[str, Any]) -> bool:
    groups = _groups(event)
    if ADMIN_GROUP in groups:
        return True
    if VIEWER_GROUP in groups:
        return False
  # Users created before groups existed (demo owner) — treat as admin until assigned viewer.
    return not groups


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


def _response(status: int, body: Any, *, extra_headers: dict[str, str] | None = None) -> dict[str, Any]:
    headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store, no-cache, private",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
    }
    if extra_headers:
        headers.update(extra_headers)
    return {
        "statusCode": status,
        "headers": headers,
        "body": json.dumps(body),
    }


def _error(status: int, message: str) -> dict[str, Any]:
    return _response(status, {"error": message})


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
    val = qs[name][0].strip()
    if len(val) > max_len:
        raise ValueError(f"{name} too long")
    return val or None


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
        return True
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
    try:
        method = (event.get("requestContext") or {}).get("http", {}).get("method", "GET")
        if method == "OPTIONS":
            return {"statusCode": 204, "headers": {}, "body": ""}

        if not _origin_verified(event):
            resp = _error(403, "forbidden")
            _log_request(event, 403)
            return resp

        path = _path(event)
        qs = _qs(event)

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
            if not _is_admin(event):
                resp = _error(403, "admin required")
                _log_request(event, 403)
                return resp
            payload = _body_json(event)
            fid = str(payload.get("fixture_id", "")).strip()
            if fid not in ALLOWED_FIXTURES:
                return _error(400, "invalid fixture_id")
            _write_active_default(fid)
            snap = _load_snapshot(fid)
            findings = snap.get("findings") or []
            resp = _response(
                200,
                {
                    "fixture_id": fid,
                    "ok": True,
                    "assets": len(snap.get("assets") or []),
                    "misconfig_findings": sum(1 for f in findings if f.get("source") == "cspm"),
                    "combo_findings": sum(1 for f in findings if f.get("source") == "toxic-combo"),
                    "nodes": len(snap.get("graph_schema") or {}),
                    "edges": 0,
                },
            )
            _log_request(event, 200)
            return resp

        fixture_id = _resolve_fixture_id(event, qs)
        snap = _load_snapshot(fixture_id)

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

        if path.startswith("/assets/") and path.count("/") == 2:
            asset_id = path.split("/")[-1]
            if not UUID_RE.match(asset_id):
                return _error(400, "invalid asset id")
            for a in snap["assets"]:
                if a.get("asset_id") == asset_id:
                    payload = dict(a)
                    payload["normalized"] = snap.get("normalized_by_asset", {}).get(asset_id)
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

        if path.startswith("/findings/") and path.endswith("/path"):
            fp = path.removeprefix("/findings/").removesuffix("/path")
            if not FP_RE.match(fp):
                return _error(400, "invalid fingerprint")
            paths = snap.get("finding_paths", {})
            if fp not in paths:
                return _error(404, "not found")
            resp = _response(200, paths[fp])
            _log_request(event, 200)
            return resp

        return _error(404, "not found")
    except ValueError as exc:
        return _error(400, str(exc))
    except Exception:  # noqa: BLE001
        LOG.exception("unhandled")
        return _error(500, "internal error")