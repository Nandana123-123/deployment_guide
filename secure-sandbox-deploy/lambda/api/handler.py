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

_SNAPSHOT: dict[str, Any] | None = None
_S3 = boto3.client("s3")

UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.I,
)
FP_RE = re.compile(r"^[a-z0-9:\-]{8,128}$", re.I)
SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}


def _load_snapshot() -> dict[str, Any]:
    global _SNAPSHOT  # noqa: PLW0603
    if _SNAPSHOT is not None:
        return _SNAPSHOT
    bucket = os.environ["DATA_BUCKET"]
    key = os.environ.get("SNAPSHOT_S3_KEY", "api/snapshot.json")
    obj = _S3.get_object(Bucket=bucket, Key=key)
    _SNAPSHOT = json.loads(obj["Body"].read().decode("utf-8"))
    return _SNAPSHOT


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
    claims = (event.get("requestContext") or {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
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

        snap = _load_snapshot()
        path = _path(event)
        qs = _qs(event)

        if path == "/health":
            body = {"status": "ok", "data": os.environ.get("SYNTHETIC_NOTICE", "synthetic")}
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