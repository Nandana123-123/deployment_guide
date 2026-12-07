import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { DashboardChartsRow } from "@/components/dashboard/DashboardChartsRow";
import { getAssetFacets, getFindingFacets, getFindings } from "@/lib/api";

export function RiskAnalyticsPage() {
  const facets = useQuery({ queryKey: ["risk-facets"], queryFn: () => getFindingFacets() });
  const assetFacets = useQuery({ queryKey: ["risk-asset-facets"], queryFn: getAssetFacets });
  const combos = useQuery({
    queryKey: ["risk-combos"],
    queryFn: () => getFindings({ source: "toxic-combo", limit: 1, offset: 0 }),
  });
  const cspm = useQuery({
    queryKey: ["risk-cspm"],
    queryFn: () => getFindings({ source: "cspm", limit: 1, offset: 0 }),
  });

  const cloudData = Object.entries(assetFacets.data?.by_cloud ?? {}).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-8">
      <motionHeader>
        <h1 className="text-2xl font-semibold">Risk Analytics</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Derived from live finding and asset facets for the active dataset.</p>
      </motionHeader>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Total findings" value={facets.data?.total ?? "—"} />
        <Stat label="CSPM findings" value={cspm.data?.total ?? "—"} />
        <Stat label="Toxic combos" value={combos.data?.total ?? "—"} />
        <Stat label="Internet-exposed assets" value={assetFacets.data?.internet_exposed ?? "—"} />
      </div>

      {cloudData.length > 0 ? (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h2 className="mb-2 text-sm font-medium text-[var(--muted)]">Findings by cloud provider (assets)</h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={cloudData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#22d3ee" />
            </BarChart>
          </ResponsiveContainer>
        </section>
      ) : null}

      <DashboardChartsRow />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="text-xs text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function motionHeader({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>;
}