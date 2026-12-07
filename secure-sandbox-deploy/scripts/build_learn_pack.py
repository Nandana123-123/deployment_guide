#!/usr/bin/env python3
"""Bundle Learn-lab static payloads for cloud Lambda (built on deploy machine)."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def _mock_neo4j_driver() -> None:
    """learn_cypher imports neo4j at module load; not needed to export templates."""
    import types

    neo4j = types.ModuleType("neo4j")

    class _Driver:  # noqa: D401
        def session(self, *args, **kwargs):
            raise RuntimeError("neo4j mock")

    class GraphDatabase:
        @staticmethod
        def driver(*_a, **_k):
            return _Driver()

    neo4j.GraphDatabase = GraphDatabase  # type: ignore[attr-defined]
    sys.modules["neo4j"] = neo4j


def _setup_paths(demo_root: Path) -> None:
    backend = demo_root / "backend"
    vendor_gw = demo_root / "vendor" / "netraom-graph-writer" / "src"
    vendor_ct = demo_root / "vendor" / "netraom-contracts" / "src"
    for p in (backend, vendor_gw, vendor_ct):
        s = str(p.resolve())
        if s not in sys.path:
            sys.path.insert(0, s)


def main() -> None:
    parser = __import__("argparse").ArgumentParser()
    parser.add_argument(
        "--demo-root",
        type=Path,
        default=Path(__file__).resolve().parents[2] / "netraom-cspm-graph-demo",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "lambda" / "api" / "data" / "learn_pack.json",
    )
    args = parser.parse_args()
    os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
    demo_root = args.demo_root.resolve()
    _setup_paths(demo_root)
    _mock_neo4j_driver()

    from app.config import DEMO_TENANT_ID  # noqa: WPS433
    from app.learn_cypher import CYPHER_TEMPLATES  # noqa: WPS433
    from app.learn_inventory import (  # noqa: WPS433
        PIPELINE_STAGES,
        get_both_payload,
        get_inventory_payload,
        list_inventory_fixtures,
    )
    from app.learn_sql_templates import SQL_TEMPLATES  # noqa: WPS433
    from app.learn_postgres import postgres_schema  # noqa: WPS433
    from app.db.session import SessionLocal  # noqa: WPS433

    fixtures_meta = list_inventory_fixtures()
    fixtures_meta["fixtures"] = [
        *fixtures_meta["fixtures"],
        {
            "id": "both",
            "label": "AWS + GCP small labs",
            "normalized_file": None,
            "raw_file": None,
            "load_fixture_key": "both",
        },
    ]

    inventory: dict[str, object] = {}
    for fid in ("aws", "gcp", "enterprise", "both"):
        if fid == "both":
            inventory[fid] = get_both_payload(normalized_preview_limit=25)
        else:
            inventory[fid] = get_inventory_payload(fid, normalized_preview_limit=25)

    with SessionLocal() as db:
        schema = postgres_schema(db)

    pack = {
        "tenant_id": str(DEMO_TENANT_ID),
        "pipeline": PIPELINE_STAGES,
        "fixtures": fixtures_meta["fixtures"],
        "inventory": inventory,
        "sql_templates": SQL_TEMPLATES,
        "cypher_templates": CYPHER_TEMPLATES,
        "postgres_schema": schema,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(pack), encoding="utf-8")
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()