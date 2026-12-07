"""Finding triage state per fixture (U13), stored in S3."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any

import boto3

_S3 = boto3.client("s3")

TRIAGE_STATUSES = frozenset({"open", "acknowledged", "in_progress", "resolved", "suppressed"})


def _key(fixture_id: str) -> str:
    prefix = os.environ.get("TRIAGE_PREFIX", "api/triage").rstrip("/")
    return f"{prefix}/{fixture_id}.json"


def load_triage(fixture_id: str) -> dict[str, Any]:
    bucket = os.environ["DATA_BUCKET"]
    try:
        obj = _S3.get_object(Bucket=bucket, Key=_key(fixture_id))
        data = json.loads(obj["Body"].read().decode("utf-8"))
        if isinstance(data, dict):
            return data
    except Exception:  # noqa: BLE001
        pass
    return {"items": {}, "updated_at": None}


def save_triage(fixture_id: str, items: dict[str, Any], *, username: str | None) -> dict[str, Any]:
    bucket = os.environ["DATA_BUCKET"]
    payload = {
        "items": items,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "updated_by": username,
    }
    body = json.dumps(payload).encode("utf-8")
    _S3.put_object(Bucket=bucket, Key=_key(fixture_id), Body=body, ServerSideEncryption="AES256")
    return payload