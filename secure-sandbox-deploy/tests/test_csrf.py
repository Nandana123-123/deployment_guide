from __future__ import annotations

import os
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "lambda" / "api"
sys.path.insert(0, str(API_DIR))

os.environ["CSRF_HMAC_SECRET"] = "test-secret-for-csrf-unit-tests"

from csrf import mint_token, verify_token  # noqa: E402


def test_csrf_roundtrip():
    tok = mint_token("user-sub-123")
    assert verify_token("user-sub-123", tok)
    assert not verify_token("other-sub", tok)
    assert not verify_token("user-sub-123", "invalid")