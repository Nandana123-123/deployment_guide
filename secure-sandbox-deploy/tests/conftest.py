"""Shared pytest setup: ensure cloud snapshot JSON exists before graph/cypher tests."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

_REPO = Path(__file__).resolve().parents[2]
_DEMO = _REPO / "netraom-cspm-graph-demo"
_SNAP_DIR = Path(__file__).resolve().parents[1] / "lambda" / "api" / "data" / "snapshots"
_GEN = _REPO / "secure-sandbox-deploy" / "scripts" / "generate_snapshot.py"


def _snapshots_present() -> bool:
    return (_SNAP_DIR / "aws.json").is_file() and (_SNAP_DIR / "enterprise.json").is_file()


def _build_snapshots() -> None:
    if not _GEN.is_file():
        raise FileNotFoundError(f"Missing snapshot generator: {_GEN}")
    if not (_DEMO / "fixtures").is_dir():
        raise FileNotFoundError(f"Missing demo fixtures tree: {_DEMO}")

    _SNAP_DIR.mkdir(parents=True, exist_ok=True)
    base = [
        sys.executable,
        str(_GEN),
        "--demo-root",
        str(_DEMO),
    ]
    specs = [
        (*base, "--fixture-id", "aws", "--fixture", "aws_toxic_ssh_bucket.json", "--out", str(_SNAP_DIR / "aws.json")),
        (
            *base,
            "--fixture-id",
            "enterprise",
            "--fixture-key",
            "enterprise",
            "--out",
            str(_SNAP_DIR / "enterprise.json"),
        ),
    ]
    for cmd in specs:
        subprocess.run(cmd, check=True, cwd=str(_REPO))


@pytest.fixture(scope="session", autouse=True)
def ensure_cloud_snapshots() -> None:
    if _snapshots_present():
        return
    _build_snapshots()