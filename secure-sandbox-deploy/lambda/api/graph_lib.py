"""In-memory trust-graph helpers for Lambda (no Neo4j)."""

from __future__ import annotations

import json
from collections import Counter
from typing import Any


def _props(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str) and value:
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return {}
    return {}


def _node_out(nodes_by_id: dict[str, dict], edges: list[dict], node_id: str) -> dict[str, Any] | None:
    raw = nodes_by_id.get(node_id)
    if not raw:
        return None
    props = _props(raw.get("props"))
    return {
        "node_id": node_id,
        "kind": raw.get("kind"),
        "name": raw.get("name"),
        "cloud": raw.get("cloud"),
        "resource_type": raw.get("resource_type"),
        "region": raw.get("region"),
        "props": props,
    }


def graph_stats(nodes: list[dict], edges: list[dict]) -> dict[str, Any]:
    by_kind_n: Counter[str] = Counter()
    for n in nodes:
        kind = n.get("kind") or "unknown"
        by_kind_n[str(kind)] += 1
    by_kind_e: Counter[str] = Counter()
    for e in edges:
        kind = e.get("kind") or "unknown"
        by_kind_e[str(kind)] += 1
    return {
        "node_count": len(nodes),
        "edge_count": len(edges),
        "nodes_by_kind": dict(by_kind_n),
        "edges_by_kind": dict(by_kind_e),
    }


def neighborhood(
    nodes: list[dict],
    edges: list[dict],
    node_id: str,
    depth: int = 2,
) -> dict[str, Any]:
    depth = max(1, min(depth, 3))
    nodes_by_id = {n["node_id"]: n for n in nodes if n.get("node_id")}
    out_adj: dict[str, list[tuple[str, dict]]] = {}
    in_adj: dict[str, list[tuple[str, dict]]] = {}
    for e in edges:
        src = e.get("src_id")
        dst = e.get("dst_id")
        if not src or not dst:
            continue
        out_adj.setdefault(src, []).append((dst, e))
        in_adj.setdefault(dst, []).append((src, e))

    visited_nodes: dict[str, dict[str, Any]] = {}
    visited_edges: dict[str, dict[str, Any]] = {}
    frontier = [node_id]
    for level in range(depth + 1):
        if not frontier:
            break
        next_frontier: list[str] = []
        for nid in frontier:
            view = _node_out(nodes_by_id, edges, nid)
            if view:
                visited_nodes[nid] = view
            for dst, e in out_adj.get(nid, []):
                eid = e.get("edge_id") or f"{nid}->{dst}"
                visited_edges[eid] = {
                    "edge_id": eid,
                    "kind": e.get("kind"),
                    "src_id": nid,
                    "dst_id": dst,
                    "props": _props(e.get("props")),
                }
                if dst not in visited_nodes and level < depth:
                    next_frontier.append(dst)
            for src, e in in_adj.get(nid, []):
                eid = e.get("edge_id") or f"{src}->{nid}"
                visited_edges[eid] = {
                    "edge_id": eid,
                    "kind": e.get("kind"),
                    "src_id": src,
                    "dst_id": nid,
                    "props": _props(e.get("props")),
                }
                if src not in visited_nodes and level < depth:
                    next_frontier.append(src)
        frontier = list(dict.fromkeys(next_frontier))
    return {"nodes": list(visited_nodes.values()), "edges": list(visited_edges.values())}


_GRAPH_PROP_KEYS = (
    "is_public",
    "is_internet_exposed",
    "is_encrypted",
    "is_critical_data",
    "anonymous_access",
    "privilege",
    "auth_type",
    "coverage",
)


def normalized_preview_for_asset(
    asset: dict[str, Any],
    nodes_by_id: dict[str, dict],
    edges: list[dict],
    *,
    edge_limit: int = 12,
) -> dict[str, Any]:
    nid = asset.get("graph_node_id") or ""
    raw = nodes_by_id.get(nid) or {}
    props = _props(raw.get("props"))
    touching = [
        e
        for e in edges
        if e.get("src_id") == nid or e.get("dst_id") == nid
    ][:edge_limit]
    highlights = {k: props[k] for k in _GRAPH_PROP_KEYS if k in props}
    return {
        "schema_version": raw.get("schema_version", "trust_graph_node.v1"),
        "kind": raw.get("kind"),
        "node_id": nid,
        "name": raw.get("name") or asset.get("display_name"),
        "source_modules": raw.get("source_modules") or [],
        "graph_props": props,
        "highlights": highlights,
        "edge_count": len(touching),
        "sample_edges": [
            {
                "kind": e.get("kind"),
                "src_id": e.get("src_id"),
                "dst_id": e.get("dst_id"),
                "props": _props(e.get("props")),
            }
            for e in touching[:6]
        ],
    }