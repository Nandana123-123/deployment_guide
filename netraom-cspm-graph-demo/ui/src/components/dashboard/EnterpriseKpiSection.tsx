import { useQuery } from "@tanstack/react-query";

import { CardSkeleton } from "@/components/ui/Skeleton";
import {
  getAssetFacets,
  getAssets,
  getFindingFacets,
  getFindings,
  getFixturesManifest,
  getLearnStats,
  getSecurityOverview,
} from "@/lib/api";

export function EnterpriseKpiSection() {
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixturesManifest });
  const active = fixtures.data?.active_fixture ?? "aws";

  const assets = useQuery({ queryKey: ["kpi-assets"], queryFn: () => getAssets({ limit: 1, offset: 0 }) });
  const facets = useQuery({ queryKey: ["kpi-facets", active], queryFn: () => getFindingFacets() });
  const combo = useQuery({
    queryKey: ["kpi-combo"],
    queryFn: () => getFindings({ source: "toxic-combo", limit: 1, offset: 0 }),
  });
  const stats = useQuery({ queryKey: ["learn-stats"], queryFn: getLearnStats, retry: 0 });
  const posture = useQuery({
    queryKey: ["kpi-posture", active],
    queryFn: () => getSecurityOverview("7d", active),
    retry: 0,
  });
  const assetFacets = useQuery({ queryKey: ["asset-facets"], queryFn: getAssetFacets });

  const loading =
    assets.isLoading || facets.isLoading || combo.isLoading || assetFacets.isLoading;

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  }

  const sev = facets.data?.by_severity ?? {};
  const nodes = stats.data?.neo4j?.node_count;
  const edges = stats.data?.neo4j?.edge_count;
  const paths = combo.data?.total ?? 0;

  const items = [
    { label: "Cloud assets", value: assetFacets.data?.total ?? assets.data?.total ?? "—" },
    { label: "Security findings", value: facets.data?.total ?? 0 },
    { label: "Critical", value: sev.critical ?? 0, tone: "text-red-400" },
    { label: "High", value: sev.high ?? 0, tone: "text-orange-400" },
    { label: "Medium", value: sev.medium ?? 0, tone: "text-yellow-300" },
    { label: "Low", value: sev.low ?? 0, tone: "text-emerald-400" },
    { label: "Toxic combinations", value: combo.data?.total ?? 0 },
    { label: "Graph nodes", value: nodes ?? "—" },
    { label: "Graph edges", value: edges ?? "—" },
    { label: "Attack paths (combos)", value: paths },
    {
      label: "Posture score",
      value: posture.data?.posture?.score ?? "—",
      suffix: posture.data?.posture?.grade ? ` (${posture.data.posture.grade})` : "",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-[var(--border)] bg-[var(--card)]/90 p-4 shadow-sm backdrop-blur-sm transition hover:border-cyan-500/30"
        >
          <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">{item.label}</div>
          <div className={`mt-1 text-2xl font-semibold tabular-nums ${item.tone ?? ""}`}>
            {item.value}
            {item.suffix ?? ""}
          </div>
        </div>
      ))}
    </div>
  );
}
