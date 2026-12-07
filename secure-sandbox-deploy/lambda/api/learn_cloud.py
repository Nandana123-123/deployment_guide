"""Learn-lab API backed by learn_pack.json + active snapshot (cloud)."""

from __future__ import annotations

import json
import re
import sqlite3
from pathlib import Path
from typing import Any

from cypher_cloud import run_cypher_template
from graph_lib import graph_stats, neighborhood

_PACK: dict[str, Any] | None = None
_FORBIDDEN_SQL = re.compile(
    r"\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy)\b",
    re.IGNORECASE,
)
_FORBIDDEN_CYPHER = re.compile(
    r"\b(create|merge|delete|detach|set|remove|drop|call\s+\{?\s*dbms)\b",
    re.IGNORECASE,
)


def _learn_pack() -> dict[str, Any]:
    global _PACK  # noqa: PLW0603
    if _PACK is None:
        path = Path(__file__).resolve().parent / "data" / "learn_pack.json"
        _PACK = json.loads(path.read_text(encoding="utf-8"))
    return _PACK


def _normalize_query(q: str) -> str:
    return " ".join(q.split())


def learn_inventory_fixtures() -> dict[str, Any]:
    pack = _learn_pack()
    return {"fixtures": pack["fixtures"], "pipeline": pack["pipeline"]}


def learn_inventory(fixture: str, preview_limit: int) -> dict[str, Any]:
    preview_limit = max(5, min(preview_limit, 100))
    pack = _learn_pack()
    inv = pack.get("inventory") or {}
    if fixture not in inv:
        raise ValueError(f"unknown fixture id: {fixture}")
    return inv[fixture]


def learn_stats_from_snapshot(snap: dict[str, Any]) -> dict[str, Any]:
    pack = _learn_pack()
    findings = snap.get("findings") or []
    cspm = sum(1 for f in findings if f.get("source") == "cspm")
    combo = sum(1 for f in findings if f.get("source") == "toxic-combo")
    nodes = snap.get("graph_nodes") or []
    edges = snap.get("graph_edges") or []
    return {
        "tenant_id": snap.get("tenant_id") or pack.get("tenant_id"),
        "postgres": {
            "assets": len(snap.get("assets") or []),
            "findings": len(findings),
            "findings_cspm": cspm,
            "findings_toxic_combo": combo,
        },
        "neo4j": graph_stats(nodes, edges),
    }


def learn_postgres_schema() -> dict[str, Any]:
    return _learn_pack()["postgres_schema"]


def learn_postgres_sample(snap: dict[str, Any], table: str, limit: int) -> dict[str, Any]:
    if table not in {"assets", "findings"}:
        raise ValueError("table must be assets or findings")
    limit = max(1, min(limit, 50))
    rows = (snap.get("assets") if table == "assets" else snap.get("findings") or [])[:limit]
    if table == "assets":
        items = [
            {
                "asset_id": r.get("asset_id"),
                "display_name": r.get("display_name"),
                "resource_type": r.get("resource_type"),
                "cloud": r.get("cloud"),
                "is_internet_exposed": r.get("is_internet_exposed"),
                "graph_node_id": r.get("graph_node_id"),
            }
            for r in rows
        ]
    else:
        items = [
            {
                "fingerprint": r.get("fingerprint"),
                "source": r.get("source"),
                "severity": r.get("severity"),
                "rule_id": r.get("rule_id"),
                "title": r.get("title"),
                "trust_graph_node_ids": r.get("trust_graph_node_ids"),
            }
            for r in rows
        ]
    return {"table": table, "limit": limit, "rows": items}


def learn_sql_templates() -> dict[str, Any]:
    return {"templates": _learn_pack()["sql_templates"]}


def learn_cypher_templates() -> dict[str, Any]:
    pack = _learn_pack()
    return {"templates": pack["cypher_templates"], "tenant_id": pack.get("tenant_id")}


def _sqlite_from_snapshot(snap: dict[str, Any]) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(
        """
        CREATE TABLE assets (
            asset_id TEXT, display_name TEXT, resource_type TEXT, cloud TEXT,
            region TEXT, is_internet_exposed INTEGER, graph_node_id TEXT, canonical_key TEXT
        );
        CREATE TABLE findings (
            fingerprint TEXT, source TEXT, severity TEXT, rule_id TEXT, title TEXT
        );
        """
    )
    for a in snap.get("assets") or []:
        conn.execute(
            """
            INSERT INTO assets VALUES (?,?,?,?,?,?,?,?)
            """,
            (
                a.get("asset_id"),
                a.get("display_name"),
                a.get("resource_type"),
                a.get("cloud"),
                a.get("region"),
                1 if a.get("is_internet_exposed") else 0,
                a.get("graph_node_id"),
                a.get("canonical_key"),
            ),
        )
    for f in snap.get("findings") or []:
        conn.execute(
            "INSERT INTO findings VALUES (?,?,?,?,?)",
            (f.get("fingerprint"), f.get("source"), f.get("severity"), f.get("rule_id"), f.get("title")),
        )
    conn.commit()
    return conn


def run_sql_lab(snap: dict[str, Any], sql: str) -> dict[str, Any]:
    cleaned = sql.strip().rstrip(";")
    if not cleaned:
        raise ValueError("SQL is empty")
    if _FORBIDDEN_SQL.search(cleaned):
        raise ValueError("Only SELECT queries are allowed in the teaching lab")
    if not re.match(r"^\s*select\b", cleaned, re.IGNORECASE):
        raise ValueError("Query must start with SELECT")
    if ";" in cleaned:
        raise ValueError("Only a single statement is allowed")
    wrapped = f"SELECT * FROM ({cleaned}) AS _lab_sub LIMIT 100"
    conn = _sqlite_from_snapshot(snap)
    try:
        cur = conn.execute(wrapped)
        columns = [d[0] for d in cur.description] if cur.description else []
        rows = [dict(zip(columns, row, strict=True)) for row in cur.fetchall()]
    finally:
        conn.close()
    return {"columns": columns, "rows": rows, "row_count": len(rows), "sql_executed": cleaned}


def run_cypher_lab(snap: dict[str, Any], cypher: str) -> dict[str, Any]:
    q = cypher.strip()
    if not q:
        raise ValueError("Cypher is empty")
    if _FORBIDDEN_CYPHER.search(q):
        raise ValueError("Write operations are not allowed in the teaching lab")
    pack = _learn_pack()
    tenant = str(snap.get("tenant_id") or pack.get("tenant_id"))
    if tenant not in q:
        raise ValueError(f"Include tenant filter tenant_id: '{tenant}' for lab safety")

    normalized_in = _normalize_query(q)
    for tpl in pack.get("cypher_templates") or []:
        if _normalize_query(tpl.get("query", "")) == normalized_in:
            out = run_cypher_template(snap, tpl["id"])
            out["cypher_executed"] = q
            return out
    raise ValueError(
        "Cloud demo runs teaching Cypher templates only. Pick a template tile in Graph lab, then Run Cypher."
    )


def _normalize_edge(e: dict[str, Any]) -> dict[str, Any]:
    src = e.get("src_id") or e.get("src")
    dst = e.get("dst_id") or e.get("dst")
    eid = e.get("edge_id") or f"{src}->{dst}"
    return {
        "edge_id": eid,
        "kind": e.get("kind"),
        "src_id": src,
        "dst_id": dst,
        "props": e.get("props") if isinstance(e.get("props"), dict) else {},
    }


def enrich_finding_path(snap: dict[str, Any], path_payload: dict[str, Any]) -> dict[str, Any]:
    """Build attack-path graph from snapshot nodes/edges (matches local Neo4j neighborhood)."""
    fp = path_payload.get("fingerprint")
    finding = next((f for f in snap.get("findings") or [] if f.get("fingerprint") == fp), {})
    graph_nodes = snap.get("graph_nodes") or []
    graph_edges = snap.get("graph_edges") or []

    seed_ids: list[str] = [str(x) for x in (finding.get("trust_graph_node_ids") or [])]
    if not seed_ids:
        seed_ids = [
            str(n.get("node_id"))
            for n in path_payload.get("nodes") or []
            if n.get("node_id")
        ]

    merged_nodes: dict[str, dict[str, Any]] = {}
    merged_edges: dict[str, dict[str, Any]] = {}

    for nid in seed_ids:
        if not nid:
            continue
        hood = neighborhood(graph_nodes, graph_edges, nid, depth=2)
        for n in hood["nodes"]:
            merged_nodes[n["node_id"]] = n
        for e in hood["edges"]:
            merged_edges[e["edge_id"]] = e

    for raw in path_payload.get("path_edges") or finding.get("path_edges") or []:
        if not isinstance(raw, dict):
            continue
        norm = _normalize_edge(raw)
        if norm.get("src_id") and norm.get("dst_id"):
            merged_edges[norm["edge_id"]] = norm

    by_node = {a.get("graph_node_id"): a for a in snap.get("assets") or [] if a.get("graph_node_id")}
    related = [by_node[nid] for nid in merged_nodes if nid in by_node]

    return {
        "fingerprint": fp,
        "title": finding.get("title") or path_payload.get("title"),
        "description": finding.get("description") or path_payload.get("description"),
        "source": finding.get("source"),
        "node_ids": seed_ids,
        "nodes": list(merged_nodes.values()),
        "edges": list(merged_edges.values()),
        "related_assets": related,
    }