import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "api"))

from step_up import auth_time_fresh  # noqa: E402


def test_auth_time_fresh_within_window():
    claims = {"auth_time": int(time.time()) - 60}
    assert auth_time_fresh(claims) is True


def test_auth_time_stale():
    claims = {"auth_time": int(time.time()) - 3600}
    assert auth_time_fresh(claims) is False