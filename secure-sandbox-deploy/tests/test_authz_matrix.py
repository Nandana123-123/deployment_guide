import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "api"))

from authz_matrix import ROUTE_POLICIES, match_policy, role_allows  # noqa: E402


def test_admin_fixture_requires_admin():
    policy = match_policy("POST", "/admin/active-fixture")
    assert policy is not None
    assert policy.step_up is True
    assert role_allows(policy, is_admin=True, authenticated=True)
    assert not role_allows(policy, is_admin=False, authenticated=True)


def test_matrix_covers_security_routes():
    paths = {p.path for p in ROUTE_POLICIES}
    assert "/security/control-health" in paths
    assert "/security/alerts" in paths