#!/usr/bin/env python3
"""Build lambda/api/data/snapshot.json from the demo aws fixture (no Docker)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter
from pathlib import Path
from uuid import UUID

# Avoid Postgres when demo backend modules import db.session
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

# Demo backend + vendor packages
def _setup_paths(demo_root: Path) -> None:
    backend = demo_root / "backend"
    vendor_gw = demo_root / "vendor" / "netraom-graph-writer" / "src"
    vendor_ct = demo_root / "vendor" / "netraom-contracts" / "src"
    for p in (backend, vendor_gw, vendor_ct):
        s = str(p.resolve())
        if s not in sys.path:
            sys.path.insert(0, s)


class _NoDb:
    def merge(self, *_args, **_kwargs) -> None:
        return None

    def commit(self) -> None:
        return None


def _assets_facets(assets: list[dict]) -> dict:
    by_cloud: Counter[str] = Counter()
    by_type: Counter[str] = Counter()
    exposed = 0
    for a in assets:
        if a.get("cloud"):
            by_cloud[a["cloud"]] += 1
        if a.get("resource_type"):
            by_type[a["resource_type"]] += 1
        if a.get("is_internet_exposed"):
            exposed += 1
    return {
        "total": len(assets),
        "internet_exposed": exposed,
        "by_cloud": dict(by_cloud),
        "by_resource_type": dict(by_type),
        "by_category": {},
        "categories": [],
    }


def _finding_path(fingerprint: str, finding: dict) -> dict:
    node_ids = [str(n) for n in (finding.get("trust_graph_node_ids") or [])]
    nodes = [{"node_id": nid, "label": nid.split(":")[-1][:48]} for nid in node_ids[:8]]
    path_edges = finding.get("path_edges") or []
    edges = list(path_edges)
    return {
        "fingerprint": fingerprint,
        "nodes": nodes,
        "edges": edges,
        "path_edges": path_edges,
        "related_assets": [],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--demo-root",
        type=Path,
        default=Path(__file__).resolve().parents[2] / ".." / ".." / "netraom-cspm-graph-demo",
    )
    parser.add_argument(
        "--fixture-id",
        default="aws",
        help="Short id used in cloud (aws, enterprise, gcp, …).",
    )
    parser.add_argument(
        "--fixture",
        default="aws_toxic_ssh_bucket.json",
        help="Normalized fixture filename under fixtures/normalized/ (ignored when --fixture-key is set).",
    )
    parser.add_argument(
        "--fixture-key",
        choices=["", "enterprise"],
        default="",
        help="Generate fixture in-process (enterprise ≈500 assets).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "lambda" / "api" / "data" / "snapshot.json",
    )
    args = parser.parse_args()
    demo_root = args.demo_root.resolve()
    _setup_paths(demo_root)

    from netraom_contracts.models.graph import TrustGraphEdge, TrustGraphNode  # noqa: WPS433
    from app.misconfig import evaluate_misconfigs  # noqa: WPS433

    def parse_graph(fixture: dict):
        nodes = [TrustGraphNode.model_validate(n) for n in fixture.get("nodes", [])]
        edges = [TrustGraphEdge.model_validate(e) for e in fixture.get("edges", [])]
        return nodes, edges
    from netraom_graph_writer.backends.networkx_mem import NetworkXTrustGraph  # noqa: WPS433
    from netraom_graph_writer.combo.engine import evaluate_combos  # noqa: WPS433

    if args.fixture_key == "enterprise":
        from app.fixture_gen import generate_enterprise_fixture  # noqa: WPS433

        fixture = generate_enterprise_fixture(target_assets=500)
    else:
        fixture_path = demo_root / "fixtures" / "normalized" / args.fixture
        fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
    tenant_id = UUID(str(fixture["tenant_id"]))
    run_id = UUID(str(fixture.get("run_id", "44444444-4444-4444-8444-444444444444")))

    nodes, edges = parse_graph(fixture)
    assets = fixture.get("assets", [])

    cspm = evaluate_misconfigs(_NoDb(), tenant_id=tenant_id, nodes=nodes, edges=edges)
    combos = evaluate_combos(
        nodes,
        edges,
        tenant_id=tenant_id,
        run_id=run_id,
        cspm_findings=cspm,
        assets=assets,
        evidence_ref=f"s3://synthetic-demo/normalized/{args.fixture}",
    )

    findings = []
    for row in cspm + combos:
        findings.append(
            {
                "fingerprint": row["fingerprint"],
                "source": row["source"],
                "rule_id": row["rule_id"],
                "title": row["title"],
                "description": row.get("description"),
                "severity": row["severity"],
                "canonical_key": row.get("canonical_key"),
                "trust_graph_node_ids": row.get("trust_graph_node_ids") or [],
                "path_edges": row.get("path_edges") or [],
                "related_assets": [],
            }
        )

    finding_paths = {
        f["fingerprint"]: _finding_path(f["fingerprint"], f) for f in findings if f["source"] == "toxic-combo"
    }

    graph_nodes = fixture.get("nodes") or []
    graph_edges = fixture.get("edges") or []
    nodes_by_id = {n["node_id"]: n for n in graph_nodes if n.get("node_id")}

    api_dir = Path(__file__).resolve().parents[1] / "lambda" / "api"
    if str(api_dir) not in sys.path:
        sys.path.insert(0, str(api_dir))
    from graph_lib import normalized_preview_for_asset  # noqa: WPS433

    normalized_by_asset: dict[str, dict] = {}
    for asset in assets:
        aid = asset.get("asset_id")
        if aid:
            normalized_by_asset[str(aid)] = normalized_preview_for_asset(asset, nodes_by_id, graph_edges)

    snapshot = {
        "fixture_id": args.fixture_id,
        "fixture": args.fixture if not args.fixture_key else args.fixture_key,
        "tenant_id": str(tenant_id),
        "synthetic": True,
        "assets": assets,
        "assets_facets": _assets_facets(assets),
        "findings": findings,
        "finding_paths": finding_paths,
        "normalized_by_asset": normalized_by_asset,
        "graph_nodes": graph_nodes,
        "graph_edges": graph_edges,
        "graph_schema": {
            "node_kinds": ["account", "identity", "resource", "network", "external"],
            "edge_kinds": [
                "owns",
                "in_subnet",
                "has_sg",
                "attached_to",
                "allows_ingress",
                "exposes",
                "can_read",
                "can_write",
                "can_admin",
                "deploys",
                "serves",
            ],
        },
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    print(f"Wrote {args.out} ({len(assets)} assets, {len(findings)} findings)")


if __name__ == "__main__":
    main()