import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DashboardChartsRow } from "@/components/dashboard/DashboardChartsRow";
import { EnterpriseKpiSection } from "@/components/dashboard/EnterpriseKpiSection";
import { WeeklyDigestCard } from "@/components/dashboard/WeeklyDigestCard";
import { WhatChangedCard } from "@/components/dashboard/WhatChangedCard";
import { DashboardSecurityBanner } from "@/components/DashboardSecurityBanner";
import { FindingsRiskSummary } from "@/components/FindingsRiskSummary";
import { RecentSecurityActivity } from "@/components/security/RecentSecurityActivity";
import {
  applyLoadResultToDashboardCache,
  DASHBOARD_CSPM_KEY,
  DASHBOARD_COMBO_KEY,
  refreshDashboardQueries,
} from "@/lib/dashboardCache";
import { getFindings, getMe, loadDemo, type DemoFixture } from "@/lib/api";

export function DashboardPage() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, retry: 0 });

  useQuery({ queryKey: [...DASHBOARD_CSPM_KEY], queryFn: () => getFindings({ source: "cspm", limit: 1, offset: 0 }) });
  useQuery({
    queryKey: [...DASHBOARD_COMBO_KEY],
    queryFn: () => getFindings({ source: "toxic-combo", limit: 1, offset: 0 }),
  });

  const load = useMutation({
    mutationFn: (fixture: DemoFixture) => loadDemo(fixture),
    onSuccess: async (data) => {
      applyLoadResultToDashboardCache(qc, data);
      await refreshDashboardQueries(qc);
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Security Dashboard</h1>
      <p className="text-sm text-[var(--muted)]">
        Cloud security posture overview — all metrics from the active API snapshot.
      </p>
      <DashboardSecurityBanner />
      <WhatChangedCard />
      <WeeklyDigestCard />
      <p className="max-w-2xl text-sm text-[var(--muted)]">
        Load the AWS lab or enterprise estate (local Docker). On cloud deploy, only admins can switch datasets.
      </p>
      <motionRow className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-900 disabled:opacity-50"
          disabled={load.isPending}
          onClick={() => load.mutate("enterprise")}
        >
          Load enterprise (~500 assets)
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
          disabled={load.isPending}
          onClick={() => load.mutate("aws")}
        >
          Small AWS lab
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
          disabled={load.isPending}
          onClick={() => load.mutate("both")}
        >
          AWS + GCP lab
        </button>
      </motionRow>
      {load.isPending ? <p className="text-sm text-[var(--muted)]">Loading graph and running detections…</p> : null}
      {load.isError ? (
        <p className="text-sm text-red-400">{load.error instanceof Error ? load.error.message : "Load failed"}</p>
      ) : null}
      {load.data ? (
        <p className="text-sm text-emerald-400">
          Loaded {load.data.assets} assets — {load.data.misconfig_findings} misconfigs, {load.data.combo_findings}{" "}
          toxic combos ({load.data.nodes} graph nodes).
        </p>
      ) : null}
      <EnterpriseKpiSection />
      <FindingsRiskSummary />
      <DashboardChartsRow />
      <RecentSecurityActivity isAdmin={me.data?.role === "admin"} />
    </div>
  );
}

function motionRow({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}