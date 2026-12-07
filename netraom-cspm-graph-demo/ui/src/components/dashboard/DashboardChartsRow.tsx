import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { getAssetFacets, getFindingFacets, getFindings, getPostureHistory } from "@/lib/api";
import { getFixturesManifest } from "@/lib/api";

const SEV_COLORS: Record<string, string> = {
  critical: "#ef4444",
  high: "#f97316",
  medium: "#eab308",
  low: "#22c55e",
  info: "#64748b",
};

export function DashboardChartsRow() {
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixturesManifest });
  const active = fixtures.data?.active_fixture ?? "aws";
  const facets = useQuery({ queryKey: ["dash-facets"], queryFn: () => getFindingFacets() });
  const assetFacets = useQuery({ queryKey: ["dash-asset-facets"], queryFn: getAssetFacets });
  const history = useQuery({
    queryKey: ["dash-posture-hist", active],
    queryFn: () => getPostureHistory(active),
    retry: 0,
  });
  const topRules = facets.data?.top_rules?.slice(0, 10) ?? [];
  const bySev = Object.entries(facets.data?.by_severity ?? {}).map(([name, value]) => ({ name, value }));
  const byType = Object.entries(assetFacets.data?.by_resource_type ?? {})
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const risky = useQuery({
    queryKey: ["dash-risky-assets"],
    queryFn: async () => {
      const r = await getFindings({ severity: "critical", limit: 20, offset: 0 });
      const counts = new Map<string, number>();
      for (const f of r.items) {
        const k = f.canonical_key ?? f.title;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([asset, count]) => ({ asset, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    },
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Findings by severity">
        {bySev.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={bySev} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80}>
                {bySev.map((e) => (
                  <Cell key={e.name} fill={SEV_COLORS[e.name] ?? "#64748b"} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <Empty />
        )}
      </ChartCard>
      <ChartCard title="Assets by resource type">
        {byType.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={byType} layout="vertical" margin={{ left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
              <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#22d3ee" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Empty />
        )}
      </ChartCard>
      <ChartCard title="Posture trend (7d)">
        {history.data?.series?.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={history.data.series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="score" fill="#38bdf8" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Empty hint="Available after security API loads." />
        )}
      </ChartCard>
      <ChartCard title="Top misconfiguration rules">
        {topRules.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topRules} layout="vertical" margin={{ left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
              <YAxis dataKey="rule_id" type="category" width={120} tick={{ fontSize: 9 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#f97316" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Empty />
        )}
      </ChartCard>
      <ChartCard title="Top risky assets (critical findings)">
        {risky.data?.length ? (
          <ul className="max-h-[220px] space-y-1 overflow-auto text-sm">
            {risky.data.map((r) => (
              <li key={r.asset} className="flex justify-between gap-2 border-b border-[var(--border)]/50 py-1">
                <span className="truncate">{r.asset}</span>
                <span className="tabular-nums text-[var(--muted)]">{r.count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </ChartCard>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)]/90 p-4">
      <h3 className="mb-2 text-sm font-medium text-[var(--muted)]">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ hint = "Load a dataset on the Dashboard." }: { hint?: string }) {
  return <p className="py-8 text-center text-sm text-[var(--muted)]">{hint}</p>;
}