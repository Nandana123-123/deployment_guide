"""CSRF tokens for state-changing API calls (HMAC bound to Cognito sub)."""

from __future__ import annotations

import base64
import hmac
import os
import time
from hashlib import sha256


def _secret() -> bytes:
    raw = os.environ.get("CSRF_HMAC_SECRET") or os.environ.get("ORIGIN_VERIFY_SECRET") or ""
    return raw.encode("utf-8")


def mint_token(subject: str) -> str:
    """Issue token valid for the current hour (new token after login ≈ session rotation)."""
    if not subject or not _secret():
        return ""
    hour = int(time.time() // 3600)
    payload = f"{subject}:{hour}".encode()
    sig = hmac.new(_secret(), payload, sha256).digest()
    return base64.urlsafe_b64encode(f"{hour}.".encode() + sig).decode().rstrip("=")


def verify_token(subject: str, token: str | None) -> bool:
    if not subject or not token or not _secret():
        return False
    try:
        padded = token + "=" * (-len(token) % 4)
        raw = base64.urlsafe_b64decode(padded.encode())
        if b"." not in raw:
            return False
        hour_s, sig = raw.split(b".", 1)
        hour = int(hour_s.decode())
        now_hour = int(time.time() // 3600)
        if abs(now_hour - hour) > 2:
            return False
        expected = hmac.new(_secret(), f"{subject}:{hour}".encode(), sha256).digest()
        return hmac.compare_digest(sig, expected)
    except (ValueError, OSError):
        return False