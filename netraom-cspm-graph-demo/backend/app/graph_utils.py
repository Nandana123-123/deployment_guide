from __future__ import annotations

from typing import Any

from netraom_graph_writer.backends.networkx_mem import NetworkXTrustGraph


def path_edges_for_nodes(graph: NetworkXTrustGraph, node_ids: list[str]) -> list[dict[str, Any]]:
    allowed = set(node_ids)
    edges: list[dict[str, Any]] = []
    seen: set[str] = set()
    for src, dst, data in graph.graph.edges(data=True):
        if src in allowed and dst in allowed:
            eid = data.get("edge_id") or f"{src}->{dst}"
            if eid in seen:
                continue
            seen.add(eid)
            edges.append(
                {
                    "edge_id": eid,
                    "kind": data.get("kind"),
                    "src_id": src,
                    "dst_id": dst,
                    "props": data.get("props") or {},
                }
            )
    return edges
