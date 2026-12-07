"""Offline tests for cloud graph + learn helpers."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1] / "lambda" / "api"
sys.path.insert(0, str(API_DIR))

from graph_lib import neighborhood, normalized_preview_for_asset  # noqa: E402
GRAPH_NEIGHBORHOOD_RE = re.compile(r"^/graph/nodes/(?P<node_id>.+)/neighborhood$")


def test_aws_snapshot_has_graph_and_neighborhood():
    snap_path = API_DIR / "data" / "snapshots" / "aws.json"
    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    assert len(snap.get("graph_nodes") or []) > 0
    assert len(snap.get("graph_edges") or []) > 0
    assert len(snap.get("normalized_by_asset") or {}) == len(snap.get("assets") or [])

    node_id = snap["assets"][0]["graph_node_id"]
    hood = neighborhood(snap["graph_nodes"], snap["graph_edges"], node_id, 2)
    assert hood["nodes"]

    path = f"/graph/nodes/{node_id}/neighborhood"
    m = GRAPH_NEIGHBORHOOD_RE.match(path)
    assert m and m.group("node_id") == node_id


def test_normalized_preview_shape():
    snap_path = API_DIR / "data" / "snapshots" / "aws.json"
    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    nodes_by_id = {n["node_id"]: n for n in snap["graph_nodes"]}
    asset = snap["assets"][0]
    prev = normalized_preview_for_asset(asset, nodes_by_id, snap["graph_edges"])
    assert prev.get("node_id") == asset["graph_node_id"]
    assert "sample_edges" in prev