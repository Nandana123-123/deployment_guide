"""Reject obvious XSS / injection patterns in query and body strings."""

from __future__ import annotations

import re

HTML_TAG = re.compile(r"<[^>]*>")
SCRIPT_HINT = re.compile(r"(javascript:|on\w+\s*=)", re.IGNORECASE)


def sanitize_query_string(value: str, *, max_len: int = 200) -> str:
    v = value.strip()
    if len(v) > max_len:
        raise ValueError("parameter too long")
    if HTML_TAG.search(v) or SCRIPT_HINT.search(v):
        raise ValueError("invalid characters in parameter")
    return v