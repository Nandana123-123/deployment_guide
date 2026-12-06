import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { GraphCanvas } from "@/components/GraphCanvas";
import { JsonPanelModal } from "@/components/JsonPanelModal";
import { getAsset, getAssetJson, getAssets, getNeighborhood } from "@/lib/api";

export function AssetDetailPage() {
  const { assetId = "" } = useParams();
  const navigate = useNavigate();
  const [jsonOpen, setJsonOpen] = useState(false);

  const assetQ = useQuery({
    queryKey: ["asset", assetId],
    queryFn: () => getAsset(assetId),
    enabled: Boolean(assetId),
  });

  const assetJsonQ = useQuery({
    queryKey: ["asset-json", assetId],
    queryFn: () => getAssetJson(assetId),
    enabled: jsonOpen && Boolean(assetId),
  });

  const nodeId = assetQ.data?.graph_node_id;
  const hoodQ = useQuery({
    queryKey: ["hood", nodeId],
    queryFn: () => getNeighborhood(nodeId!, 2),
    enabled: Boolean(nodeId),
  });

  const assetsQ = useQuery({
    queryKey: ["assets", "all-for-graph-nav"],
    queryFn: () => getAssets({ limit: 200, offset: 0 }),
  });

  const onNodeClick = (clickedNodeId: string) => {
    const match = assetsQ.data?.items.find((a) => a.graph_node_id === clickedNodeId);
    if (match) {
      navigate(`/assets/${match.asset_id}`);
    }
  };

  const asset = assetQ.data;
  const norm = asset?.normalized;
  const pkg = assetJsonQ.data;

  const rawPayload = pkg?.raw_collector;
  const rawSynthetic =
    rawPayload && typeof rawPayload === "object" && "synthetic" in rawPayload && rawPayload.synthetic;

  const jsonSections = pkg
    ? [
        {
          id: "raw",
          label: rawSynthetic ? "Raw cloud inventory (synthetic collector)" : "Raw cloud inventory (collector)",
          data: rawPayload ?? { message: "No raw shard available." },
          note:
            pkg.note ??
            (rawSynthetic
              ? "Representative API response for this resource type (enterprise load)."
              : undefined),
        },
        {
          id: "normalized",
          label: "Normalized (trust graph bundle)",
          data:
            pkg.normalized ??
            (pkg.neo4j_node
              ? { trust_graph_node: pkg.neo4j_node, message: "Edges loaded from Neo4j neighborhood." }
              : { message: "Load demo data from Dashboard first." }),
        },
        {
          id: "portal",
          label: "Portal asset (Postgres / API)",
          data: pkg.portal_asset,
        },
      ]
    : [];

  const graphPropsDisplay =
    norm?.graph_props && Object.keys(norm.graph_props).length > 0
      ? norm.graph_props
      : norm?.highlights && Object.keys(norm.highlights).length > 0
        ? norm.highlights
        : null;

  return (
    <div className="space-y-6">
      <Link to="/assets" className="inline-flex items-center gap-2 text-sm text-[var(--muted)]">
        <ArrowLeft className="h-4 w-4" />
        Back to inventory
      </Link>
      {asset ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold">{asset.display_name ?? asset.canonical_key}</h1>
              <p className="mt-1 break-all text-sm text-[var(--muted)]">{asset.graph_node_id}</p>
            </div>
            <button
              type="button"
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-white/5"
              onClick={() => setJsonOpen(true)}
            >
              View raw JSON
            </button>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Portal (Postgres)
                </h2>
                <Row label="Cloud" value={asset.cloud} />
                <Row label="Type" value={asset.resource_type} />
                <Row label="Region" value={asset.region} />
                <Row label="Internet exposed" value={String(asset.is_internet_exposed ?? "—")} />
                {Object.keys(asset.props ?? {}).length > 0 && (
                  <pre className="mt-2 overflow-auto rounded bg-black/30 p-3 text-xs">
                    {JSON.stringify(asset.props, null, 2)}
                  </pre>
                )}
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Normalized (trust graph node)
                </h2>
                {norm ? (
                  <>
                    <Row label="Schema" value={norm.schema_version} />
                    <Row label="Kind" value={norm.kind} />
                    <Row label="Graph edges (1-hop)" value={String(norm.edge_count ?? 0)} />
                    <Row
                      label="Source"
                      value={norm.source_modules?.join(", ") ?? "—"}
                    />
                    {norm.highlights && Object.keys(norm.highlights).length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-[var(--border)] pt-2">
                        <p className="text-xs text-[var(--muted)]">Algorithm props (CSPM / combos)</p>
                        {Object.entries(norm.highlights).map(([k, v]) => (
                          <Row key={k} label={k} value={String(v)} />
                        ))}
                      </div>
                    )}
                    {graphPropsDisplay ? (
                      <pre className="mt-2 overflow-auto rounded bg-black/30 p-3 text-xs">
                        {JSON.stringify(graphPropsDisplay, null, 2)}
                      </pre>
                    ) : (
                      <p className="text-xs text-[var(--muted)]">
                        No extra graph props on this node (isolated filler asset is common in enterprise load).
                      </p>
                    )}
                    {norm.sample_edges && norm.sample_edges.length > 0 && (
                      <div className="mt-2 border-t border-[var(--border)] pt-2">
                        <p className="mb-1 text-xs text-[var(--muted)]">Sample TRUST_EDGE (1-hop)</p>
                        <ul className="space-y-1 text-xs font-mono text-[var(--muted)]">
                          {norm.sample_edges.map((e, i) => (
                            <li key={i}>
                              {e.kind}: {shortId(e.src_id)} → {shortId(e.dst_id)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[var(--muted)]">Loading normalized fields…</p>
                )}
              </section>
            </div>
            <div>
              <h2 className="mb-2 text-sm font-medium text-[var(--muted)]">
                Neighborhood (click a node to jump if it is an inventory asset)
              </h2>
              {hoodQ.isError && (
                <p className="mb-2 text-sm text-red-400">
                  Graph failed to load: {hoodQ.error instanceof Error ? hoodQ.error.message : "unknown error"}
                </p>
              )}
              {hoodQ.isLoading && <p className="text-[var(--muted)]">Loading graph…</p>}
              {hoodQ.data && hoodQ.data.nodes.length === 0 && (
                <p className="text-[var(--muted)]">
                  No graph nodes found in Neo4j for this asset. Try Dashboard → Load enterprise (or a lab) again.
                </p>
              )}
              {hoodQ.data && hoodQ.data.nodes.length > 0 && (
                <>
                  {hoodQ.data.edges.length === 0 && (
                    <p className="mb-2 text-xs text-[var(--muted)]">
                      Single-node neighborhood — no trust edges within 2 hops (typical for internal filler buckets).
                    </p>
                  )}
                  <GraphCanvas
                    nodes={hoodQ.data.nodes}
                    edges={hoodQ.data.edges}
                    centerId={nodeId}
                    onNodeClick={onNodeClick}
                  />
                </>
              )}
            </div>
          </div>
        </>
      ) : assetQ.isError ? (
        <p className="text-red-400">Asset not found.</p>
      ) : (
        <p className="text-[var(--muted)]">Loading asset…</p>
      )}

      <JsonPanelModal
        open={jsonOpen}
        onClose={() => setJsonOpen(false)}
        title="Asset JSON (raw → normalized → portal)"
        sections={jsonSections}
      />
      {jsonOpen && assetJsonQ.isLoading && (
        <p className="fixed bottom-4 right-4 rounded-lg bg-[var(--card)] px-3 py-2 text-sm shadow-lg">
          Loading JSON…
        </p>
      )}
    </div>
  );
}

function shortId(id?: string) {
  if (!id) return "—";
  const parts = id.split(/[/:]/);
  return parts[parts.length - 1] || id;
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="text-right">{value ?? "—"}</span>
    </div>
  );
}
