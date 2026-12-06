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
    () =>
      nodes.map((n, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const hl = highlightNodeIds?.has(n.node_id) || n.node_id === centerId;
        return {
          id: n.node_id,
          data: { label: nodeLabel(n) },
          position: { x: col * 220, y: row * 100 },
          style: {
            ...kindStyle(n.kind, n.props),
            padding: 8,
            borderRadius: 8,
            fontSize: 12,
            width: 180,
            boxShadow: hl ? "0 0 0 2px #3b82f6" : undefined,
          },
        };
      }),
    [nodes, centerId, highlightNodeIds],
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
