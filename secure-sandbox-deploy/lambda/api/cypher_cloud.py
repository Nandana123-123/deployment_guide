"""Run teaching Cypher templates against in-memory snapshot graphs (cloud demo)."""

from __future__ import annotations

import json
from typing import Any

from graph_lib import graph_stats


def _props_blob(node: dict[str, Any]) -> str:
    p = node.get("props")
    if isinstance(p, dict):
        return json.dumps(p).lower()
    return str(p or "").lower()


def _props(node: dict[str, Any]) -> dict[str, Any]:
    p = node.get("props")
    if isinstance(p, dict):
        return p
    if isinstance(p, str) and p:
        try:
            return json.loads(p)
        except json.JSONDecodeError:
            return {}
    return {}


class GraphContext:
    def __init__(self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> None:
        self.nodes = nodes
        self.edges = edges
        self.by_id = {n["node_id"]: n for n in nodes if n.get("node_id")}

    def out_edges(self, node_id: str, *, kind: str | None = None) -> list[dict[str, Any]]:
        out = []
        for e in self.edges:
            if e.get("src_id") != node_id:
                continue
            if kind and e.get("kind") != kind:
                continue
            out.append(e)
        return out

    def in_edges(self, node_id: str, *, kind: str | None = None) -> list[dict[str, Any]]:
        out = []
        for e in self.edges:
            if e.get("dst_id") != node_id:
                continue
            if kind and e.get("kind") != kind:
                continue
            out.append(e)
        return out


def run_cypher_template(snap: dict[str, Any], template_id: str) -> dict[str, Any]:
    nodes = snap.get("graph_nodes") or []
    edges = snap.get("graph_edges") or []
    ctx = GraphContext(nodes, edges)

    if template_id == "cy_b1_counts_by_kind":
        rows = [{"kind": k, "c": v} for k, v in graph_stats(nodes, edges)["nodes_by_kind"].items()]
        rows.sort(key=lambda r: (-r["c"], r["kind"]))
        return _table(["kind", "c"], rows[:20])

    if template_id == "cy_b2_edge_counts":
        rows = [{"edge_kind": k, "c": v} for k, v in graph_stats(nodes, edges)["edges_by_kind"].items()]
        rows.sort(key=lambda r: (-r["c"], r["edge_kind"]))
        return _table(["edge_kind", "c"], rows[:20])

    if template_id == "lab1_public_resources":
        rows = []
        for n in nodes:
            if n.get("kind") != "resource":
                continue
            blob = _props_blob(n)
            if "is_public" in blob or "is_internet_exposed" in blob:
                rows.append(
                    {
                        "name": n.get("name"),
                        "type": n.get("resource_type"),
                        "props": _props(n),
                    }
                )
        return _table(["name", "type", "props"], rows[:25])

    if template_id == "lab2_world_ssh":
        return _ingress_port(ctx, "22", ("control", "destination", "ingress"))

    if template_id == "lab4_apigw":
        rows = []
        for n in nodes:
            if n.get("resource_type") != "apigateway_rest_api":
                continue
            if "none" in _props_blob(n):
                rows.append({"api": n.get("name"), "props": _props(n)})
        return _table(["api", "props"], rows[:15])

    if template_id == "cy_m2_public_rds":
        rows = []
        for n in nodes:
            rt = str(n.get("resource_type") or "")
            if "rds" not in rt.lower():
                continue
            if "public" in _props_blob(n):
                rows.append({"db": n.get("name"), "region": n.get("region"), "props": _props(n)})
        return _table(["db", "region", "props"], rows[:15])

    if template_id == "cy_m3_internet_lb":
        rows = []
        for n in nodes:
            rt = str(n.get("resource_type") or "").lower()
            if "load_balancer" not in rt and "elb" not in rt and "nlb" not in rt and "alb" not in rt:
                continue
            blob = _props_blob(n)
            if "internet" in blob or "is_public" in blob:
                rows.append({"lb": n.get("name"), "type": n.get("resource_type"), "props": _props(n)})
        return _table(["lb", "type", "props"], rows[:15])

    if template_id == "cy_m4_can_write_public":
        rows = []
        for e in edges:
            if e.get("kind") != "can_write":
                continue
            ident = ctx.by_id.get(e.get("src_id", ""), {})
            bucket = ctx.by_id.get(e.get("dst_id", ""), {})
            if ident.get("kind") != "identity" or bucket.get("kind") != "resource":
                continue
            if bucket.get("resource_type") not in {"s3_bucket", "gcs_bucket"}:
                continue
            rows.append(
                {
                    "identity": ident.get("name"),
                    "bucket": bucket.get("name"),
                    "edge_props": _props(e),
                }
            )
        return _table(["identity", "bucket", "edge_props"], rows[:20])

    if template_id == "cy_m5_world_rdp":
        return _ingress_port(ctx, "3389", ("control", "ingress"))

    if template_id == "lab3_t2_path":
        return _t2_ssh_bucket_paths(ctx)

    if template_id == "cy_m7_t1_public_writable":
        rows = []
        for e in edges:
            if e.get("kind") != "can_write":
                continue
            ident = ctx.by_id.get(e.get("src_id", ""), {})
            bucket = ctx.by_id.get(e.get("dst_id", ""), {})
            blob = _props_blob(bucket)
            if "is_public" in blob or "anonymous" in blob:
                rows.append(
                    {
                        "storage": bucket.get("name"),
                        "identity": ident.get("name"),
                        "type": bucket.get("resource_type"),
                    }
                )
        return _table(["storage", "identity", "type"], rows[:15])

    if template_id == "cy_m8_t9_admin_internet":
        rows = []
        for n in nodes:
            if n.get("kind") != "resource":
                continue
            if "is_internet_exposed" not in _props_blob(n) and "is_public" not in _props_blob(n):
                continue
            for e in edges:
                if e.get("kind") != "attached_to" or e.get("dst_id") != n.get("node_id"):
                    continue
                ident = ctx.by_id.get(e.get("src_id", ""), {})
                if "admin" in _props_blob(ident):
                    rows.append(
                        {
                            "compute": n.get("name"),
                            "identity": ident.get("name"),
                            "identity_props": _props(ident),
                        }
                    )
        return _table(["compute", "identity", "identity_props"], rows[:15])

    if template_id == "cy_a1_t5_compute_critical":
        rows = []
        for n in nodes:
            if "is_internet_exposed" not in _props_blob(n):
                continue
            for e1 in edges:
                if e1.get("dst_id") != n.get("node_id") or e1.get("kind") != "attached_to":
                    continue
                ident = ctx.by_id.get(e1.get("src_id", ""), {})
                for e2 in ctx.out_edges(ident.get("node_id", "")):
                    if e2.get("kind") not in {"can_read", "can_write", "can_admin"}:
                        continue
                    data = ctx.by_id.get(e2.get("dst_id", ""), {})
                    if "is_critical_data" in _props_blob(data):
                        rows.append(
                            {
                                "vm": n.get("name"),
                                "identity": ident.get("name"),
                                "access": e2.get("kind"),
                                "data_store": data.get("name"),
                            }
                        )
        return _table(["vm", "identity", "access", "data_store"], rows[:15])

    if template_id == "cy_a2_t7_db_path":
        rows = []
        for n in nodes:
            if "rds" not in str(n.get("resource_type") or "").lower():
                continue
            if "public" not in _props_blob(n):
                continue
            hops = []
            for e in edges:
                if e.get("dst_id") == n.get("node_id"):
                    hop = ctx.by_id.get(e.get("src_id", ""), {})
                    if hop.get("name"):
                        hops.append(hop.get("name"))
            rows.append({"database": n.get("name"), "db_props": _props(n), "related_hops": hops[:5]})
        return _table(["database", "db_props", "related_hops"], rows[:10])

    if template_id == "cy_a3_apigw_deploys_lambda":
        rows = []
        for e in edges:
            if e.get("kind") != "deploys":
                continue
            api = ctx.by_id.get(e.get("src_id", ""), {})
            fn = ctx.by_id.get(e.get("dst_id", ""), {})
            if "none" in _props_blob(api):
                rows.append(
                    {
                        "api": api.get("name"),
                        "target": fn.get("name"),
                        "target_type": fn.get("resource_type"),
                    }
                )
        return _table(["api", "target", "target_type"], rows[:15])

    if template_id == "cy_a4_lb_serves_compute":
        rows = []
        for e in edges:
            if e.get("kind") != "serves":
                continue
            lb = ctx.by_id.get(e.get("src_id", ""), {})
            vm = ctx.by_id.get(e.get("dst_id", ""), {})
            blob = _props_blob(lb)
            if "internet" in blob or "is_public" in blob:
                rows.append(
                    {
                        "load_balancer": lb.get("name"),
                        "backend": vm.get("name"),
                        "backend_type": vm.get("resource_type"),
                    }
                )
        return _table(["load_balancer", "backend", "backend_type"], rows[:15])

    if template_id == "cy_a5_shortest_ssh_bucket":
        return _t2_ssh_bucket_paths(ctx, extra_cols=True)

    if template_id == "cy_a6_exposes_external":
        rows = []
        for e in edges:
            if e.get("kind") != "exposes":
                continue
            res = ctx.by_id.get(e.get("src_id", ""), {})
            ext = ctx.by_id.get(e.get("dst_id", ""), {})
            if ext.get("kind") != "external":
                continue
            rows.append(
                {
                    "resource": res.get("name"),
                    "type": res.get("resource_type"),
                    "principal": ext.get("name"),
                    "props": _props(e),
                }
            )
        return _table(["resource", "type", "principal", "props"], rows[:20])

    raise ValueError(f"Template {template_id} is not supported in cloud demo yet — try B1, B2, or B3.")


def _table(columns: list[str], rows: list[dict[str, Any]]) -> dict[str, Any]:
    return {"columns": columns, "rows": rows, "row_count": len(rows)}


def _ingress_port(ctx: GraphContext, port: str, col_names: tuple[str, str] | tuple[str, str, str]) -> dict[str, Any]:
    rows = []
    for e in ctx.edges:
        if e.get("kind") != "allows_ingress":
            continue
        ep = _props_blob(e)
        if port not in ep:
            continue
        sg = ctx.by_id.get(e.get("src_id", ""), {})
        dst = ctx.by_id.get(e.get("dst_id", ""), {})
        if len(col_names) == 2:
            rows.append({col_names[0]: sg.get("name"), col_names[1]: _props(e)})
        else:
            rows.append(
                {
                    col_names[0]: sg.get("name"),
                    col_names[1]: dst.get("name") or dst.get("node_id"),
                    col_names[2]: _props(e),
                }
            )
    keys = list(col_names)
    return _table(keys, rows[:25])


def _t2_ssh_bucket_paths(ctx: GraphContext, *, extra_cols: bool = False) -> dict[str, Any]:
    rows = []
    for e in ctx.edges:
        if e.get("kind") != "allows_ingress" or "22" not in _props_blob(e):
            continue
        sg_id = e.get("src_id")
        for e_sg in ctx.edges:
            if e_sg.get("kind") != "has_sg" or e_sg.get("dst_id") != sg_id:
                continue
            vm_id = e_sg.get("src_id")
            vm = ctx.by_id.get(vm_id, {})
            for e_att in ctx.edges:
                if e_att.get("kind") != "attached_to" or e_att.get("dst_id") != vm_id:
                    continue
                role_id = e_att.get("src_id")
                role = ctx.by_id.get(role_id, {})
                for e_w in ctx.edges:
                    if e_w.get("kind") != "can_write" or e_w.get("src_id") != role_id:
                        continue
                    bucket = ctx.by_id.get(e_w.get("dst_id", ""), {})
                    blob = _props_blob(bucket)
                    if "is_public" not in blob and "is_critical_data" not in blob:
                        continue
                    if extra_cols:
                        rows.append(
                            {
                                "sg": ctx.by_id.get(sg_id, {}).get("name"),
                                "vm": vm.get("name"),
                                "role": role.get("name"),
                                "bucket": bucket.get("name"),
                            }
                        )
                    else:
                        rows.append(
                            {"vm": vm.get("name"), "role": role.get("name"), "bucket": bucket.get("name")}
                        )
    cols = ["sg", "vm", "role", "bucket"] if extra_cols else ["vm", "role", "bucket"]
    return _table(cols, rows[:10])