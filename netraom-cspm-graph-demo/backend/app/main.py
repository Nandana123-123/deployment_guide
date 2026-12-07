from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.combos import evaluate_and_persist_combos
from app.asset_json import build_asset_json_package, build_normalized_preview
from app.asset_filters import (
    ASSET_CATEGORIES,
    CATEGORY_LABELS,
    apply_asset_filters,
    asset_sort_column,
)
from app.config import DEMO_TENANT_ID, FIXTURES_DIR
from app.db.models import AssetRow, FindingRow
from app.db.session import get_db
from app.fixture_gen import generate_enterprise_fixture
from app.ingest import ingest_fixture, ingest_fixture_dict
from app.misconfig import evaluate_misconfigs
from app.db.session import engine
from app.learn_cypher import CYPHER_TEMPLATES, graph_stats, run_cypher_lab
from app.learn_inventory import get_both_payload, get_inventory_payload, list_inventory_fixtures
from app.learn_postgres import postgres_sample, postgres_schema, run_select_sql, validate_select_only
from app.learn_sql_templates import SQL_TEMPLATES
from app.neo4j_client import Neo4jClient

import os

_ENV = os.environ.get("CSPM_ENV", "development")
_DOCS = None if _ENV == "production" else "/docs"

app = FastAPI(title="CSPM Trust Graph Demo", version="0.1.0", docs_url=_DOCS, redoc_url=_DOCS)

# Teaching labs (UI + markdown docs); omitted from /docs and /openapi.json.
learn_router = APIRouter(prefix="/learn", include_in_schema=False)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_neo4j: Neo4jClient | None = None


def neo4j_client() -> Neo4jClient:
    global _neo4j
    if _neo4j is None:
        _neo4j = Neo4jClient()
    return _neo4j


@app.on_event("startup")
def _startup() -> None:
    neo = neo4j_client()
    with neo._driver.session() as session:  # noqa: SLF001
        session.run(
            "CREATE CONSTRAINT trust_graph_node_id IF NOT EXISTS "
            "FOR (n:TrustGraphNode) REQUIRE (n.tenant_id, n.node_id) IS UNIQUE"
        )


class LoadRequest(BaseModel):
    fixture: str = "aws"


FIXTURE_MAP = {
    "aws": "aws_toxic_ssh_bucket.json",
    "gcp": "gcp_toxic_ssh_bucket.json",
    "both": "both",
    "enterprise": "enterprise",
}

_ACTIVE_DEMO_FIXTURE = "aws"


def _run_detection(
    db: Session,
    neo: Neo4jClient,
    *,
    nodes: list,
    edges: list,
    run_id: UUID,
    all_patterns: bool,
    demo_patterns: bool,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    cspm = evaluate_misconfigs(db, tenant_id=DEMO_TENANT_ID, nodes=nodes, edges=edges)
    assets = [
        {
            "asset_id": str(r.asset_id),
            "canonical_key": r.canonical_key,
            "graph_node_id": r.graph_node_id,
        }
        for r in db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).all()
    ]
    combos = evaluate_and_persist_combos(
        db,
        neo,
        tenant_id=DEMO_TENANT_ID,
        run_id=run_id,
        nodes=nodes,
        edges=edges,
        cspm_findings=cspm,
        assets=assets,
        all_patterns=all_patterns,
        include_demo_patterns=demo_patterns,
    )
    return cspm, combos


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/me")
def me_local() -> dict[str, Any]:
    return {"username": "local-dev", "groups": ["admin"], "role": "admin"}


@app.get("/fixtures")
def fixtures_manifest() -> dict[str, Any]:
    return {
        "fixtures": [{"id": k} for k in FIXTURE_MAP],
        "default_fixture": "aws",
        "active_fixture": _ACTIVE_DEMO_FIXTURE,
    }


@app.post("/demo/reset")
def demo_reset(db: Session = Depends(get_db)) -> dict[str, str]:
    neo = neo4j_client()
    neo.clear_tenant(DEMO_TENANT_ID)
    db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).delete()
    db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).delete()
    db.commit()
    return {"status": "reset", "tenant_id": str(DEMO_TENANT_ID)}


@app.post("/demo/load")
def demo_load(body: LoadRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    global _ACTIVE_DEMO_FIXTURE
    neo = neo4j_client()
    demo_reset(db)
    key = body.fixture.lower()
    if key not in FIXTURE_MAP:
        raise HTTPException(400, f"fixture must be one of {list(FIXTURE_MAP)}")
    _ACTIVE_DEMO_FIXTURE = key

    all_nodes: list = []
    all_edges: list = []
    run_id: UUID | None = None
    all_patterns = key in {"enterprise", "both"}
    demo_patterns = key == "enterprise"

    if key == "enterprise":
        fixture = generate_enterprise_fixture(target_assets=500)
        nodes, edges, fixture = ingest_fixture_dict(db, neo, fixture)
        all_nodes.extend(nodes)
        all_edges.extend(edges)
        run_id = UUID(str(fixture["run_id"]))
    else:
        files = (
            ["aws_toxic_ssh_bucket.json", "gcp_toxic_ssh_bucket.json"]
            if key == "both"
            else [FIXTURE_MAP[key]]
        )
        for name in files:
            path = FIXTURES_DIR / name
            if not path.is_file():
                raise HTTPException(404, f"fixture not found: {path}")
            nodes, edges, fixture = ingest_fixture(db, neo, path)
            all_nodes.extend(nodes)
            all_edges.extend(edges)
            run_id = UUID(str(fixture["run_id"]))

    assert run_id is not None
    cspm, combos = _run_detection(
        db,
        neo,
        nodes=all_nodes,
        edges=all_edges,
        run_id=run_id,
        all_patterns=all_patterns,
        demo_patterns=demo_patterns,
    )
    asset_count = db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).count()
    return {
        "tenant_id": str(DEMO_TENANT_ID),
        "nodes": len(all_nodes),
        "edges": len(all_edges),
        "assets": asset_count,
        "misconfig_findings": len(cspm),
        "combo_findings": len(combos),
    }


@app.get("/assets/facets")
def asset_facets(db: Session = Depends(get_db)) -> dict[str, Any]:
    base = db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID)
    rows = base.all()
    by_cloud: dict[str, int] = {}
    by_type: dict[str, int] = {}
    by_category: dict[str, int] = {k: 0 for k in ASSET_CATEGORIES}
    exposed = 0
    for r in rows:
        if r.cloud:
            by_cloud[r.cloud] = by_cloud.get(r.cloud, 0) + 1
        if r.resource_type:
            by_type[r.resource_type] = by_type.get(r.resource_type, 0) + 1
            for cat, types in ASSET_CATEGORIES.items():
                if r.resource_type in types:
                    by_category[cat] += 1
        if r.is_internet_exposed:
            exposed += 1
    return {
        "total": len(rows),
        "internet_exposed": exposed,
        "by_cloud": by_cloud,
        "by_resource_type": dict(sorted(by_type.items(), key=lambda x: (-x[1], x[0]))),
        "by_category": by_category,
        "categories": [{"id": k, "label": CATEGORY_LABELS[k]} for k in ASSET_CATEGORIES],
    }


@app.get("/assets")
def list_assets(
    db: Session = Depends(get_db),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None),
    cloud: str | None = Query(None),
    category: str | None = Query(None, description="compute|storage|serverless|database|network|identity|api|secrets"),
    resource_type: str | None = Query(None),
    internet_exposed: bool | None = Query(None),
    sort: str = Query("name", pattern="^(name|type|cloud|region|exposed)$"),
    order: str = Query("asc", pattern="^(asc|desc)$"),
) -> dict[str, Any]:
    base = db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID)
    base = apply_asset_filters(
        base,
        q=q,
        cloud=cloud,
        category=category,
        resource_type=resource_type,
        internet_exposed=internet_exposed,
    )
    total = base.count()
    col = asset_sort_column(sort)
    ordering = col.asc() if order == "asc" else col.desc()
    rows = base.order_by(ordering, AssetRow.display_name).offset(offset).limit(limit).all()
    return {"items": [_asset_dict(r) for r in rows], "total": total, "limit": limit, "offset": offset}


@app.get("/assets/by-node/{graph_node_id:path}")
def asset_by_graph_node(graph_node_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = (
        db.query(AssetRow)
        .filter(AssetRow.tenant_id == DEMO_TENANT_ID, AssetRow.graph_node_id == graph_node_id)
        .one_or_none()
    )
    if not row:
        raise HTTPException(404, "no inventory asset for this graph node")
    return _asset_dict(row)


@app.get("/assets/{asset_id}")
def get_asset(asset_id: UUID, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = (
        db.query(AssetRow)
        .filter(AssetRow.tenant_id == DEMO_TENANT_ID, AssetRow.asset_id == asset_id)
        .one_or_none()
    )
    if not row:
        raise HTTPException(404, "asset not found")
    neo = neo4j_client()
    payload = _asset_dict(row)
    payload["normalized"] = build_normalized_preview(row, neo)
    return payload


@app.get("/assets/{asset_id}/json")
def get_asset_json(asset_id: UUID, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = (
        db.query(AssetRow)
        .filter(AssetRow.tenant_id == DEMO_TENANT_ID, AssetRow.asset_id == asset_id)
        .one_or_none()
    )
    if not row:
        raise HTTPException(404, "asset not found")
    neo = neo4j_client()
    return build_asset_json_package(row, neo)


@app.get("/graph/nodes/{node_id:path}/neighborhood")
def graph_neighborhood(
    node_id: str,
    depth: int = Query(2, ge=1, le=3),
) -> dict[str, Any]:
    neo = neo4j_client()
    return neo.get_neighborhood(DEMO_TENANT_ID, node_id, depth)


@app.get("/graph/schema")
def graph_schema() -> dict[str, Any]:
    return {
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
    }


SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}


@app.get("/findings/facets")
def findings_facets(
    source: str | None = Query(None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    base = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID)
    if source:
        base = base.filter(FindingRow.source == source)
    rows = base.all()
    by_severity: dict[str, int] = {}
    by_rule: dict[str, int] = {}
    for r in rows:
        by_severity[r.severity] = by_severity.get(r.severity, 0) + 1
        by_rule[r.rule_id] = by_rule.get(r.rule_id, 0) + 1
    top_rules = sorted(by_rule.items(), key=lambda x: (-x[1], x[0]))[:15]
    return {
        "total": len(rows),
        "by_severity": by_severity,
        "top_rules": [{"rule_id": rid, "count": c} for rid, c in top_rules],
    }


@app.get("/findings")
def list_findings(
    source: str | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None),
    severity: str | None = Query(None),
    rule_id: str | None = Query(None),
    sort: str = Query("severity", pattern="^(severity|title|rule)$"),
    order: str = Query("asc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    base = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID)
    if source:
        base = base.filter(FindingRow.source == source)
    if severity:
        base = base.filter(FindingRow.severity == severity.lower())
    if rule_id:
        base = base.filter(FindingRow.rule_id == rule_id)
    if q:
        like = f"%{q.strip()}%"
        base = base.filter(FindingRow.title.ilike(like) | FindingRow.rule_id.ilike(like))
    total = base.count()
    if sort == "severity":
        all_rows = base.all()
        all_rows.sort(
            key=lambda r: (SEVERITY_ORDER.get(r.severity, 99), (r.title or "").lower()),
            reverse=order == "desc",
        )
        rows = all_rows[offset : offset + limit]
    else:
        col = FindingRow.title if sort == "title" else FindingRow.rule_id
        ordering = col.asc() if order == "asc" else col.desc()
        rows = base.order_by(ordering, FindingRow.title).offset(offset).limit(limit).all()
    node_map = _asset_lookup_by_nodes(
        db,
        [nid for r in rows for nid in (r.trust_graph_node_ids or [])],
    )
    items = [_finding_dict(r, node_map) for r in rows]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@app.get("/findings/{fingerprint}/path")
def finding_path(fingerprint: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.query(FindingRow).filter(FindingRow.fingerprint == fingerprint).one_or_none()
    if not row:
        raise HTTPException(404, "finding not found")
    neo = neo4j_client()
    node_ids = [str(n) for n in (row.trust_graph_node_ids or [])]
    if not node_ids and row.canonical_key:
        node_ids = [row.canonical_key]

    nodes: dict[str, dict[str, Any]] = {}
    edges: dict[str, dict[str, Any]] = {}
    for nid in node_ids:
        hood = neo.get_neighborhood(DEMO_TENANT_ID, nid, depth=2)
        for n in hood["nodes"]:
            nodes[n["node_id"]] = n
        for e in hood["edges"]:
            edges[e["edge_id"]] = e

    path_edges = row.path_edges or []
    for e in path_edges:
        edges[e.get("edge_id", f"{e.get('src_id')}->{e.get('dst_id')}")] = e

    related = _asset_lookup_by_nodes(db, list(nodes.keys()))
    return {
        "fingerprint": row.fingerprint,
        "title": row.title,
        "description": row.description,
        "source": row.source,
        "node_ids": node_ids,
        "edges": list(edges.values()),
        "nodes": list(nodes.values()),
        "related_assets": list(related.values()),
    }


def _asset_lookup_by_nodes(db: Session, node_ids: list[str]) -> dict[str, dict[str, Any]]:
    if not node_ids:
        return {}
    rows = (
        db.query(AssetRow)
        .filter(AssetRow.tenant_id == DEMO_TENANT_ID, AssetRow.graph_node_id.in_(node_ids))
        .all()
    )
    return {r.graph_node_id: _asset_dict(r) for r in rows}


def _asset_dict(row: AssetRow) -> dict[str, Any]:
    return {
        "asset_id": str(row.asset_id),
        "tenant_id": str(row.tenant_id),
        "graph_node_id": row.graph_node_id,
        "canonical_key": row.canonical_key,
        "display_name": row.display_name,
        "cloud": row.cloud,
        "resource_type": row.resource_type,
        "region": row.region,
        "is_internet_exposed": row.is_internet_exposed,
        "props": row.props,
    }


class SqlLabRequest(BaseModel):
    sql: str


class CypherLabRequest(BaseModel):
    cypher: str


@learn_router.get("/inventory/fixtures")
def learn_inventory_fixture_list() -> dict[str, Any]:
    data = list_inventory_fixtures()
    data["fixtures"] = [
        *data["fixtures"],
        {
            "id": "both",
            "label": "AWS + GCP small labs",
            "normalized_file": None,
            "raw_file": None,
            "load_fixture_key": "both",
        },
    ]
    return data


@learn_router.get("/inventory")
def learn_inventory(
    fixture: str = Query("aws", pattern="^(aws|gcp|both|enterprise)$"),
    preview_limit: int = Query(25, ge=5, le=100),
) -> dict[str, Any]:
    try:
        if fixture == "both":
            return get_both_payload(normalized_preview_limit=preview_limit)
        return get_inventory_payload(fixture, normalized_preview_limit=preview_limit)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@learn_router.get("/stats")
def learn_stats(db: Session = Depends(get_db)) -> dict[str, Any]:
    neo = neo4j_client()
    asset_total = db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).count()
    finding_total = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).count()
    cspm = (
        db.query(FindingRow)
        .filter(FindingRow.tenant_id == DEMO_TENANT_ID, FindingRow.source == "cspm")
        .count()
    )
    combo = (
        db.query(FindingRow)
        .filter(FindingRow.tenant_id == DEMO_TENANT_ID, FindingRow.source == "toxic-combo")
        .count()
    )
    graph = graph_stats(neo, DEMO_TENANT_ID)
    return {
        "tenant_id": str(DEMO_TENANT_ID),
        "postgres": {
            "assets": asset_total,
            "findings": finding_total,
            "findings_cspm": cspm,
            "findings_toxic_combo": combo,
        },
        "neo4j": graph,
    }


@learn_router.get("/postgres/schema")
def learn_postgres_schema(db: Session = Depends(get_db)) -> dict[str, Any]:
    return postgres_schema(db)


@learn_router.get("/postgres/sample")
def learn_postgres_sample(
    table: str = Query(..., pattern="^(assets|findings)$"),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return postgres_sample(db, table, limit=limit)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@learn_router.get("/sql/templates")
def learn_sql_templates() -> dict[str, Any]:
    return {"templates": SQL_TEMPLATES}


@learn_router.post("/sql")
def learn_sql(body: SqlLabRequest) -> dict[str, Any]:
    try:
        validate_select_only(body.sql)
        return run_select_sql(engine, body.sql, max_rows=100)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@learn_router.get("/cypher/templates")
def learn_cypher_templates() -> dict[str, Any]:
    return {"templates": CYPHER_TEMPLATES, "tenant_id": str(DEMO_TENANT_ID)}


@learn_router.post("/cypher")
def learn_cypher(body: CypherLabRequest) -> dict[str, Any]:
    neo = neo4j_client()
    try:
        return run_cypher_lab(neo, body.cypher)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


app.include_router(learn_router)


def _local_posture_with_areas(findings: list[FindingRow], *, asset_count: int | None = None) -> dict[str, Any]:
    posture = _local_posture(findings, asset_count=asset_count)
    try:
        import sys
        from pathlib import Path

        sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "secure-sandbox-deploy" / "lambda" / "api"))
        from security_simulate import simulate  # noqa: WPS433

        posture["area_scores"] = simulate(int(posture["score"]), [])["areas"]
    except Exception:  # noqa: BLE001
        posture["area_scores"] = []
    return posture


def _local_posture(findings: list[FindingRow], *, asset_count: int | None = None) -> dict[str, Any]:
    import math

    weights = {"critical": 12, "high": 6, "medium": 3, "low": 1, "info": 0}
    counts: dict[str, int] = {}
    penalty = 0
    for row in findings:
        sev = (row.severity or "info").lower()
        counts[sev] = counts.get(sev, 0) + 1
        penalty += weights.get(sev, 0)
    if not findings:
        return {"score": 100, "grade": "A", "penalty_points": 0, "critical": 0, "high": 0, "medium": 0, "low": 0}
    n = len(findings)
    ch = counts.get("critical", 0) + counts.get("high", 0)
    med = counts.get("medium", 0)
    assets = asset_count if asset_count and asset_count > 0 else max(n, 1)
    density = n / assets
    risk_pts = (
        8 * math.log1p(ch)
        + 4 * math.log1p(med)
        + 2 * math.log1p(n)
        + 3 * math.log1p(max(0, density - 0.5))
    )
    score = max(0, min(100, round(100 - risk_pts)))
    details = [
        {"factor": "Critical & high findings", "impact": -round(8 * math.log1p(ch)), "detail": f"{ch} critical/high"},
        {"factor": "Medium findings", "impact": -round(4 * math.log1p(med)), "detail": f"{med} medium"},
        {"factor": "Total open findings", "impact": -round(2 * math.log1p(n)), "detail": f"{n} findings"},
        {
            "factor": "Finding density per asset",
            "impact": -round(3 * math.log1p(max(0, density - 0.5))),
            "detail": f"{density:.2f} per asset",
        },
    ]
    grade = "A" if score >= 90 else "B" if score >= 75 else "C" if score >= 60 else "D" if score >= 40 else "F"
    return {
        "score": score,
        "grade": grade,
        "penalty_points": penalty,
        "critical": counts.get("critical", 0),
        "high": counts.get("high", 0),
        "medium": counts.get("medium", 0),
        "low": counts.get("low", 0),
        "breakdown": details,
    }


@app.get("/security/overview")
def security_overview_local(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Local Docker stack: findings-backed security summary (no Cognito)."""
    findings = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).all()
    asset_count = db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).count()
    by_sev: dict[str, int] = {}
    for row in findings:
        by_sev[row.severity] = by_sev.get(row.severity, 0) + 1
    return {
        "status": "local-dev",
        "role": "admin",
        "active_fixture": _ACTIVE_DEMO_FIXTURE,
        "asset_count": asset_count,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "posture": _local_posture_with_areas(findings, asset_count=asset_count),
        "controls_summary": {"active": 3, "total": 5},
        "aggregates": {
            "total_events": 0,
            "successful_logins": 0,
            "failed_logins": 0,
            "suspicious_activities": 0,
            "blocked_requests": 0,
            "detected_vulnerabilities": len(findings),
            "vulnerabilities_by_severity": by_sev,
            "unauthorized_api_4xx": 0,
            "events_by_day": [],
            "severity_distribution": {},
            "top_event_types": [],
        },
        "metrics": {"api_traffic": []},
    }


@app.get("/security/events")
def security_events_local() -> dict[str, Any]:
    return {"items": [], "total": 0}


@app.get("/security/controls")
def security_controls_local() -> dict[str, Any]:
    controls = [
        {"id": "local_api", "name": "Local API (no auth)", "status": "optional", "detail": "Docker lab only."},
        {"id": "sql_lab", "name": "Read-only SQL lab", "status": "active", "detail": "SELECT-only queries in Learn."},
        {"id": "synthetic", "name": "Synthetic data only", "status": "active", "detail": "No customer cloud credentials."},
    ]
    return {
        "controls": controls,
        "active_count": sum(1 for c in controls if c["status"] == "active"),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/security/my-activity")
def security_my_activity_local() -> dict[str, Any]:
    return {"username": "local", "items": [], "total": 0}


@app.get("/security/csrf")
def security_csrf_local() -> dict[str, Any]:
    return {"token": "local-dev-csrf", "usage": "CSRF enforced on cloud deploy only."}


@app.get("/security/control-health")
def security_control_health_local() -> dict[str, Any]:
    return {
        "status": "pass",
        "passing": 3,
        "failing": 0,
        "checks": [
            {"id": "synthetic", "name": "Synthetic data only", "status": "pass", "detail": "Local lab"},
            {"id": "sql_lab", "name": "SQL lab SELECT-only", "status": "pass", "detail": "Learn routes"},
            {"id": "honeytokens", "name": "Honeytoken decoys", "status": "pass", "detail": "Cloud Lambda"},
        ],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/security/alerts")
def security_alerts_local() -> dict[str, Any]:
    return {"items": [], "total": 0, "generated_at": datetime.now(timezone.utc).isoformat()}


_LOCAL_TRIAGE: dict[str, dict[str, Any]] = {}


@app.get("/findings/triage")
def findings_triage_local() -> dict[str, Any]:
    return {"items": _LOCAL_TRIAGE, "updated_at": None}


@app.post("/security/simulate")
def security_simulate_local(body: dict[str, Any], db: Session = Depends(get_db)) -> dict[str, Any]:
    import sys

    sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[3] / "secure-sandbox-deploy" / "lambda" / "api"))
    from security_simulate import simulate  # noqa: WPS433

    findings = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).all()
    posture = _local_posture(findings, asset_count=db.query(AssetRow).filter(AssetRow.tenant_id == DEMO_TENANT_ID).count())
    fix_ids = body.get("fix_ids") or []
    return simulate(int(posture["score"]), [str(x) for x in fix_ids if x])


@app.get("/security/posture-history")
def security_posture_history_local(db: Session = Depends(get_db)) -> dict[str, Any]:
    from datetime import date, timedelta

    findings = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).all()
    score = int(_local_posture(findings)["score"])
    series = []
    for i in range(6, -1, -1):
        d = date.today() - timedelta(days=i)
        series.append(
            {
                "date": d.isoformat(),
                "label": "Today" if i == 0 else f"-{i}d",
                "score": max(0, score - i * 2),
            }
        )
    series[-1]["score"] = score
    return {"fixture_id": _ACTIVE_DEMO_FIXTURE, "series": series}


@app.get("/security/heartbeat")
def security_heartbeat_local() -> dict[str, Any]:
    cells = []
    for i in range(47, -1, -1):
        status = "fail" if i == 27 else "warn" if i % 9 == 0 and i else "pass"
        cells.append(
            {
                "status": status,
                "minutes_ago": i * 5,
                "ts": datetime.now(timezone.utc).isoformat(),
                "label": "now" if i == 0 else f"{i * 5} min ago",
            }
        )
    return {"cells": cells, "interval_minutes": 5}


@app.get("/security/identities")
def security_identities_local() -> dict[str, Any]:
    return {
        "items": [
            {"id": "viewer-user", "name": "viewer-user", "type": "Cognito user (viewer)", "risk": "low", "reaches": 3, "detail": "Read-only snapshot access."},
            {"id": "admin-user", "name": "admin-user", "type": "Cognito user (admin)", "risk": "high", "reaches": 41, "detail": "Fixture switch + audit log."},
        ]
    }


@app.get("/security/digest")
def security_digest_local(db: Session = Depends(get_db)) -> dict[str, Any]:
    findings = db.query(FindingRow).filter(FindingRow.tenant_id == DEMO_TENANT_ID).all()
    score = int(_local_posture(findings)["score"])
    return {
        "summary": f"Local lab: {len(findings)} open findings, posture {score}.",
        "score_delta": 3,
        "score_now": score,
        "score_week_ago": max(0, score - 3),
        "open_findings": len(findings),
        "top_fixes": [{"id": "s3_public", "title": "Close public S3 bucket access", "points": 12}],
    }


def _finding_dict(row: FindingRow, node_assets: dict[str, dict[str, Any]]) -> dict[str, Any]:
    related: list[dict[str, Any]] = []
    for nid in row.trust_graph_node_ids or []:
        if nid in node_assets:
            related.append(node_assets[nid])
    if not related and row.canonical_key and row.canonical_key in node_assets:
        related.append(node_assets[row.canonical_key])
    return {
        "fingerprint": row.fingerprint,
        "source": row.source,
        "rule_id": row.rule_id,
        "title": row.title,
        "description": row.description,
        "severity": row.severity,
        "ssvc_action": row.ssvc_action,
        "exposure": row.exposure,
        "canonical_key": row.canonical_key,
        "trust_graph_node_ids": row.trust_graph_node_ids,
        "path_edges": row.path_edges,
        "related_assets": related,
    }
