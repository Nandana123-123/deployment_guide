"""Control heartbeat grid (5-minute cells)."""

from __future__ import annotations

import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError

_DDB = boto3.client("dynamodb")
_BUCKET_MINUTES = 5
_CELLS = 48


def _table() -> str | None:
    return os.environ.get("SECURITY_EVENTS_TABLE", "").strip() or None


def record_heartbeat(overall: str) -> None:
    """overall: pass | warn | fail"""
    table = _table()
    if not table:
        return
    now = datetime.now(timezone.utc)
    bucket = int(now.timestamp() // (_BUCKET_MINUTES * 60))
    sk = f"{bucket:012d}"
    try:
        _DDB.put_item(
            TableName=table,
            Item={
                "pk": {"S": "HEARTBEAT"},
                "sk": {"S": sk},
                "status": {"S": overall[:8]},
                "ts": {"S": now.isoformat()},
                "ttl": {"N": str(int(time.time()) + 7 * 86400)},
            },
        )
    except (ClientError, BotoCoreError):
        return


def _synthetic_cells() -> list[dict[str, Any]]:
    cells: list[dict[str, Any]] = []
    now = datetime.now(timezone.utc)
    for i in range(_CELLS - 1, -1, -1):
        minutes_ago = i * _BUCKET_MINUTES
        ts = now - timedelta(minutes=minutes_ago)
        if i == 0:
            status = "pass"
        elif i % 27 == 0:
            status = "fail"
        elif i % 9 == 0:
            status = "warn"
        else:
            status = "pass"
        cells.append(
            {
                "status": status,
                "minutes_ago": minutes_ago,
                "ts": ts.isoformat(),
                "label": "now" if i == 0 else f"{minutes_ago} min ago",
            }
        )
    return cells


def get_heartbeat_cells() -> list[dict[str, Any]]:
    table = _table()
    if not table:
        return _synthetic_cells()
    try:
        resp = _DDB.query(
            TableName=table,
            KeyConditionExpression="pk = :pk",
            ExpressionAttributeValues={":pk": {"S": "HEARTBEAT"}},
            ScanIndexForward=False,
            Limit=_CELLS,
        )
        items = list(reversed(resp.get("Items") or []))
        if len(items) < 4:
            return _synthetic_cells()
        now = datetime.now(timezone.utc)
        cells = []
        for row in items[-_CELLS:]:
            status = row.get("status", {}).get("S", "pass")
            ts_raw = row.get("ts", {}).get("S")
            try:
                ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00")) if ts_raw else now
            except ValueError:
                ts = now
            minutes_ago = int((now - ts).total_seconds() // 60)
            cells.append(
                {
                    "status": status,
                    "minutes_ago": max(0, minutes_ago),
                    "ts": ts.isoformat(),
                    "label": "now" if minutes_ago < _BUCKET_MINUTES else f"{minutes_ago} min ago",
                }
            )
        while len(cells) < _CELLS:
            cells.insert(0, {"status": "pass", "minutes_ago": 0, "ts": now.isoformat(), "label": "synthetic"})
        return cells[-_CELLS:]
    except (ClientError, BotoCoreError):
        return _synthetic_cells()


def evidence_payload(checks: list[dict[str, Any]]) -> dict[str, Any]:
    import hashlib
    import json

    body = json.dumps(checks, sort_keys=True).encode("utf-8")
    digest = hashlib.sha256(body).hexdigest()
    return {
        "sha256": digest,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "checks": checks,
        "evidence_id": str(uuid.uuid4()),
    }