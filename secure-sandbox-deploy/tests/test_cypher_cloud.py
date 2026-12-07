"""Cypher template + finding path tests (cloud)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "lambda" / "api"
sys.path.insert(0, str(API_DIR))

from cypher_cloud import run_cypher_template  # noqa: E402
from learn_cloud import enrich_finding_path  # noqa: E402


def _snap():
    raw = Path(__file__).resolve().parents[1] / "lambda" / "api" / "data" / "snapshots" / "aws.json"
    if not raw.is_file():
        raw = Path(__file__).resolve().parents[1] / "lambda" / "api" / "data" / "snapshots" / "enterprise.json"
    return json.loads(raw.read_text(encoding="utf-8"))


def test_m3_internet_lb_template_runs():
    snap = _snap()
    out = run_cypher_template(snap, "cy_m3_internet_lb")
    assert "columns" in out and "rows" in out


def test_enrich_finding_path_includes_edges():
    snap = _snap()
    combo = next(f for f in snap["findings"] if f.get("source") == "toxic-combo")
    fp = combo["fingerprint"]
    payload = snap["finding_paths"].get(fp, {"fingerprint": fp, "nodes": []})
    body = enrich_finding_path(snap, payload)
    assert len(body["nodes"]) >= 2
    assert len(body["edges"]) >= 1