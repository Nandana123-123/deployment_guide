"""Step-up authentication checks (I3)."""

from __future__ import annotations

import time
from typing import Any

STEP_UP_WINDOW_SECONDS = int(__import__("os").environ.get("STEP_UP_WINDOW_SECONDS", "300"))


def auth_time_fresh(claims: dict[str, Any]) -> bool:
    """True when the user completed primary auth within the step-up window."""
    raw = claims.get("auth_time")
    if raw is None:
        return False
    try:
        auth_time = int(raw)
    except (TypeError, ValueError):
        return False
    return int(time.time()) - auth_time <= STEP_UP_WINDOW_SECONDS