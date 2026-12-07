import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { GraphCanvas } from "@/components/GraphCanvas";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { getAssets, getLearnStats, getNeighborhood } from "@/lib/api";

const LEGEND = [
  { label: "Identity", color: "#a78bfa" },
  { label: "Network / exposed", color: "#ef4444" },
  { label: "External", color: "#f97316" },
  { label: "Default resource", color: "#64748b" },
];

export function TrustGraphPage() {
  const location = useLocation() as { state?: { nodeId?: string } };
  const [nodeId, setNodeId] = useState(location.state?.nodeId ?? "");
  const [depth, setDepth] = useState(2);
  const [selected, setSelected] = useState<string | null>(null);

  const stats = useQuery({ queryKey: ["learn-stats"], queryFn: getLearnStats, retry: 0 });
  const seed = useQuery({
    queryKey: ["graph-seed-asset"],
    queryFn: () => getAssets({ limit: 1, internet_exposed: true, offset: 0 }),
    retry: 0,
  });

  const activeNode = nodeId || seed.data?.items[0]?.graph_node_id || "";

  const hood = useQuery({
    queryKey: ["trust-graph", activeNode, depth],
    queryFn: () => getNeighborhood(activeNode, depth),
    enabled: Boolean(activeNode),
  });

  const highlightEdges = useMemo(() => {
    if (!selected) return undefined;
    return new Set(
      (hood.data?.edges ?? []).filter((e) => e.src_id === selected || e.dst_id === selected).map((e) => e.edge_id),
    );
  }, [hood.data, selected]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Trust Graph</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Interactive resource relationships from the active snapshot. {stats.data?.neo4j.node_count ?? "—"} nodes ·{" "}
          {stats.data?.neo4j.edge_count ?? "—"} edges in graph store.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          className="min-w-[240px] flex-1 rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
          placeholder="Graph node ID to explore…"
          data-global-search="true"
          value={nodeId}
          onChange={(e) => setNodeId(e.target.value)}
        />
        <select
          className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
          value={depth}
          onChange={(e) => setDepth(Number(e.target.value))}
        >
          <option value={1}>Depth 1</option>
          <option value={2}>Depth 2</option>
          <option value={3}>Depth 3</option>
        </select>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
          onClick={() => {
            setNodeId("");
            setSelected(null);
          }}
        >
          Reset view
        </button>
      </div>

      <motionLegend>
        {LEGEND.map((l) => (
          <span key={l.label} className="flex items-center gap-1 text-xs text-[var(--muted)]">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
      </motionLegend>

      {hood.isLoading ? (
        <CardSkeleton />
      ) : hood.isError || !hood.data ? (
        <p className="text-sm text-red-300">Could not load graph neighborhood. Load a dataset first.</p>
      ) : (
        <>
          <p className="text-xs text-[var(--muted)]">
            Showing {hood.data.nodes.length} nodes · {hood.data.edges.length} edges
          </p>
          <GraphCanvas
            nodes={hood.data.nodes}
            edges={hood.data.edges}
            centerId={activeNode}
            highlightNodeIds={selected ? new Set([selected]) : undefined}
            highlightEdgeIds={highlightEdges}
            onNodeClick={setSelected}
          />
        </>
      )}

      {selected ? (
        <motionPanel className="rounded-xl border border-cyan-500/30 bg-[var(--card)] p-4 text-sm">
          <p>
            Selected <strong>{selected}</strong>
          </p>
          <Link className="text-[var(--accent)] underline" to={`/findings?tab=toxic-combo&q=${encodeURIComponent(selected)}`}>
            View related findings →
          </Link>
        </motionPanel>
      ) : null}
    </div>
  );
}

function motionLegend({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-4">{children}</div>;
}

function motionPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}