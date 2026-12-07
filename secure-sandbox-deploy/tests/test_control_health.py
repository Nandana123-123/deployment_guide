import os
import sys

os.environ.setdefault("CSRF_HMAC_SECRET", "unit-test-secret")

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "api"))

from control_health import control_health_checks  # noqa: E402


def test_control_health_returns_checks():
    payload = control_health_checks()
    assert "checks" in payload
    assert payload["passing"] >= 1
    ids = {c["id"] for c in payload["checks"]}
    assert "csrf_hmac" in ids
    assert "honeytokens" in ids