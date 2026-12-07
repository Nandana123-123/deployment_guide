import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "api"))

from security_simulate import grade_from_score, simulate  # noqa: E402


def test_simulate_caps_at_100():
    result = simulate(24, ["s3_public", "iam_wildcard", "mfa_admin", "sg_ssh", "rotate_origin"])
    assert result["projected_score"] == 64
    assert result["grade"] == "D"


def test_grade_thresholds():
    assert grade_from_score(90) == "A"
    assert grade_from_score(64) == "D"