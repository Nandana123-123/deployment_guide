import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";

import type { GraphEdge, GraphNode } from "@/lib/api";

function nodeLabel(n: GraphNode) {
  return n.name ?? n.node_id.split("/").pop() ?? n.node_id;
}

/** Left-to-right layers when edges exist (attack-path style); else grid fallback. */
function layoutNodes(nodes: GraphNode[], edges: GraphEdge[]) {
  const pos = new Map<string, { x: number; y: number }>();
  if (!edges.length || !nodes.length) {
    return pos;
  }
  const ids = new Set(nodes.map((n) => n.node_id));
  const out = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const id of ids) indeg.set(id, 0);
  for (const e of edges) {
    if (!ids.has(e.src_id) || !ids.has(e.dst_id)) continue;
    out.set(e.src_id, [...(out.get(e.src_id) ?? []), e.dst_id]);
    indeg.set(e.dst_id, (indeg.get(e.dst_id) ?? 0) + 1);
  }
  let layer0 = [...ids].filter((id) => (indeg.get(id) ?? 0) === 0);
  if (!layer0.length) layer0 = [nodes[0]!.node_id];
  const layerOf = new Map<string, number>();
  const q = [...layer0];
  layer0.forEach((id) => layerOf.set(id, 0));
  while (q.length) {
    const cur = q.shift()!;
    const nextL = (layerOf.get(cur) ?? 0) + 1;
    for (const dst of out.get(cur) ?? []) {
      if (!layerOf.has(dst) || (layerOf.get(dst)! < nextL)) {
        layerOf.set(dst, nextL);
        q.push(dst);
      }
    }
  }
  const byLayer = new Map<number, string[]>();
  for (const n of nodes) {
    const L = layerOf.get(n.node_id) ?? 0;
    byLayer.set(L, [...(byLayer.get(L) ?? []), n.node_id]);
  }
  for (const [layer, list] of byLayer) {
    list.forEach((id, idx) => {
      pos.set(id, { x: layer * 240, y: idx * 110 });
    });
  }
  return pos;
}

function kindStyle(kind?: string, props?: Record<string, unknown>) {
  const pub = props?.is_public || props?.is_internet_exposed;
  if (kind === "identity") return { border: "2px solid #a78bfa", background: "#1e1b4b" };
  if (kind === "network") return { border: "2px solid #38bdf8", background: "#0c4a6e" };
  if (kind === "external") return { border: "2px solid #f97316", background: "#431407" };
  if (pub) return { border: "2px solid #ef4444", background: "#450a0a" };
  return { border: "1px solid #334155", background: "#1e293b" };
}

export function GraphCanvas({
  nodes,
  edges,
  centerId,
  highlightNodeIds,
  highlightEdgeIds,
  onNodeClick,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  centerId?: string;
  highlightNodeIds?: Set<string>;
  highlightEdgeIds?: Set<string>;
  onNodeClick?: (nodeId: string) => void;
}) {
  const flowNodes: Node[] = useMemo(
    () => {
      const positions = layoutNodes(nodes, edges);
      return nodes.map((n, i) => {
        const pos = positions.get(n.node_id) ?? { x: (i % 4) * 220, y: Math.floor(i / 4) * 100 };
        const hl = highlightNodeIds?.has(n.node_id) || n.node_id === centerId;
        return {
          id: n.node_id,
          data: { label: nodeLabel(n) },
          position: pos,
          style: {
            ...kindStyle(n.kind, n.props),
            padding: 8,
            borderRadius: 8,
            fontSize: 12,
            width: 180,
            boxShadow: hl ? "0 0 0 2px #3b82f6" : undefined,
          },
        };
      });
    },
    [nodes, edges, centerId, highlightNodeIds],
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => {
        const hl = highlightEdgeIds?.has(e.edge_id);
        const port = e.props?.port ?? e.props?.port_from;
        const label = [e.kind, port ? `:${port}` : ""].filter(Boolean).join("");
        return {
          id: e.edge_id,
          source: e.src_id,
          target: e.dst_id,
          label,
          animated: hl,
          style: { stroke: hl ? "#f87171" : "#64748b", strokeWidth: hl ? 2.5 : 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, color: hl ? "#f87171" : "#64748b" },
        };
      }),
    [edges, highlightEdgeIds],
  );

  return (
    <div className="h-[480px] rounded-xl border border-[var(--border)] bg-[#0a0e13]">
      <ReactFlowProvider>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          fitView
          onNodeClick={(_, node) => onNodeClick?.(node.id)}
        >
          <MiniMap pannable zoomable />
          <Controls />
          <Background gap={16} color="#1f2937" />
        </ReactFlow>
      </ReactFlowProvider>
    </div>
  );
}
