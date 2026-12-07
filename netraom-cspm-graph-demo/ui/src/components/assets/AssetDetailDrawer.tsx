import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { GraphCanvas } from "@/components/GraphCanvas";
import { SeverityBadge } from "@/components/SeverityBadge";
import { getAsset, getFindings, getNeighborhood } from "@/lib/api";
import { assetRouteId } from "@/lib/api";

export function AssetDetailDrawer({ assetId, onClose }: { assetId: string; onClose: () => void }) {
  const asset = useQuery({ queryKey: ["asset", assetId], queryFn: () => getAsset(assetId) });
  const findings = useQuery({
    queryKey: ["asset-findings", assetId],
    queryFn: () => getFindings({ q: asset.data?.canonical_key ?? assetId, limit: 10, offset: 0 }),
    enabled: Boolean(asset.data),
  });
  const hood = useQuery({
    queryKey: ["asset-hood", asset.data?.graph_node_id],
    queryFn: () => getNeighborhood(asset.data!.graph_node_id, 1),
    enabled: Boolean(asset.data?.graph_node_id),
  });

  return (
    <dialog className="fixed inset-0 z-50 flex justify-end bg-black/40 p-0">
      <motionPanel className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border)] bg-[var(--card)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] p-4">
          <h2 className="font-semibold">Asset details</h2>
          <button type="button" className="text-sm text-[var(--muted)]" onClick={onClose}>
            Close
          </button>
        </div>
        <motionScroll className="flex-1 overflow-y-auto p-4 text-sm">
          {asset.isLoading ? (
            <p className="text-[var(--muted)]">Loading…</p>
          ) : asset.data ? (
            <>
              <p className="text-lg font-medium">{asset.data.display_name ?? asset.data.canonical_key}</p>
              <p className="text-xs text-[var(--muted)]">{asset.data.resource_type} · {asset.data.cloud} · {asset.data.region}</p>
              <p className="mt-2">
                Internet exposed: <strong>{asset.data.is_internet_exposed ? "Yes" : "No"}</strong>
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/assets/${assetRouteId(asset.data)}`}
                  className="rounded border border-[var(--border)] px-2 py-1 text-xs"
                >
                  Full detail page
                </Link>
                <Link
                  to={`/trust-graph`}
                  state={{ nodeId: asset.data.graph_node_id }}
                  className="rounded bg-[var(--accent)] px-2 py-1 text-xs text-slate-900"
                >
                  Open in Trust Graph
                </Link>
              </div>
              <h3 className="mt-6 font-medium">Findings</h3>
              <ul className="mt-2 space-y-2">
                {(findings.data?.items ?? []).map((f) => (
                  <li key={f.fingerprint} className="rounded border border-[var(--border)] p-2">
                    <SeverityBadge severity={f.severity} /> {f.title}
                  </li>
                ))}
                {!findings.data?.items.length ? (
                  <li className="text-[var(--muted)]">No findings matched this asset key.</li>
                ) : null}
              </ul>
              {hood.data ? (
                <>
                  <h3 className="mt-6 font-medium">Neighborhood</h3>
                  <GraphCanvas nodes={hood.data.nodes} edges={hood.data.edges} centerId={asset.data.graph_node_id} />
                </>
              ) : null}
            </>
          ) : (
            <p className="text-red-300">Asset not found.</p>
          )}
        </motionScroll>
      </motionPanel>
    </dialog>
  );
}

function motionPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}

function motionScroll({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}