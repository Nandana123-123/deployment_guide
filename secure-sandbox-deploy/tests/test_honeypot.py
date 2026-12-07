import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "api"))

from honeypot import is_honey_fingerprint, is_honey_username  # noqa: E402


def test_honey_fingerprint_prefix():
    assert is_honey_fingerprint("fp:honey:decoy-admin")
    assert is_honey_fingerprint("fp:honey:anything")
    assert not is_honey_fingerprint("fp:real:abc123")


def test_honey_username():
    assert is_honey_username("decoy-admin@honeypot.invalid")
    assert not is_honey_username("demo@example.com")