import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { DashboardChartsRow } from "@/components/dashboard/DashboardChartsRow";
import { EnterpriseKpiSection } from "@/components/dashboard/EnterpriseKpiSection";
import { WeeklyDigestCard } from "@/components/dashboard/WeeklyDigestCard";
import { WhatChangedCard } from "@/components/dashboard/WhatChangedCard";
import { FindingsRiskSummary } from "@/components/FindingsRiskSummary";
import { RecentSecurityActivity } from "@/components/security/RecentSecurityActivity";
import { StepUpDialog } from "@/components/StepUpDialog";
import { DashboardSecurityBanner } from "@/components/DashboardSecurityBanner";
import {
  applyLoadResultToDashboardCache,
  DASHBOARD_ASSETS_KEY,
  DASHBOARD_COMBO_KEY,
  DASHBOARD_CSPM_KEY,
  refreshDashboardQueries,
} from "@/lib/dashboardCache";
import { getAssets, getFindings, loadDemo, type DemoFixture } from "@/lib/api";
import { loadSession } from "@/lib/auth";

type Me = { username?: string; groups: string[]; role: string };
type FixturesResp = {
  fixtures: { id: string; label?: string; asset_count?: number }[];
  active_fixture?: string;
};

async function getMe(): Promise<Me> {
  const token = loadSession()?.idToken;
  const res = await fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<Me>;
}

async function getFixtures(): Promise<FixturesResp> {
  const token = loadSession()?.idToken;
  const res = await fetch("/api/fixtures", { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<FixturesResp>;
}

export function DashboardPage() {
  const qc = useQueryClient();
  const [pendingFixture, setPendingFixture] = useState<DemoFixture | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixtures });
  const assets = useQuery({
    queryKey: [...DASHBOARD_ASSETS_KEY],
    queryFn: () => getAssets({ limit: 1, offset: 0 }),
  });
  const isAdmin = me.data?.role === "admin";

  const load = useMutation({
    mutationFn: (fixture: DemoFixture) => loadDemo(fixture),
    onSuccess: async (data) => {
      applyLoadResultToDashboardCache(qc, data);
      await refreshDashboardQueries(qc);
      qc.invalidateQueries({ queryKey: ["fixtures"] });
      setPendingFixture(null);
      setConfirmText("");
    },
    onError: async (err: Error) => {
      if (err.message.includes("step_up_required") || err.message.includes("401")) {
        setStepUpOpen(true);
      }
    },
  });

  const requestFixtureSwitch = (fixture: DemoFixture) => {
    setPendingFixture(fixture);
    setConfirmText("");
  };

  const confirmSwitch = () => {
    if (!pendingFixture) return;
    if (confirmText !== pendingFixture) return;
    setStepUpOpen(true);
  };

  const misQuery = useQuery({
    queryKey: [...DASHBOARD_CSPM_KEY],
    queryFn: () => getFindings({ source: "cspm", limit: 1, offset: 0 }),
  });
  const comboQuery = useQuery({
    queryKey: [...DASHBOARD_COMBO_KEY],
    queryFn: () => getFindings({ source: "toxic-combo", limit: 1, offset: 0 }),
  });

  const statsLoading =
    load.isPending || assets.isFetching || misQuery.isFetching || comboQuery.isFetching;

  const active = fixtures.data?.active_fixture ?? "aws";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">CSPM Trust Graph</h1>
      <DashboardSecurityBanner />
      <WhatChangedCard />
      <WeeklyDigestCard />
      <p className="max-w-2xl text-[var(--muted)]">
        Cloud snapshots (synthetic only). Switch between the small AWS lab and the ~500-asset enterprise
        estate. Switching is <strong>admin-only</strong>; viewers can still read inventory and findings.
      </p>
      <p className="text-sm text-[var(--muted)]">
        Signed in as <strong>{me.data?.username ?? "…"}</strong> · role <strong>{me.data?.role ?? "…"}</strong> ·
        active fixture <strong>{active}</strong>
      </p>
      <div id="fixture-switch" className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          disabled={load.isPending || !isAdmin}
          onClick={() => requestFixtureSwitch("enterprise")}
        >
          Use enterprise (~500 assets)
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
          disabled={load.isPending || !isAdmin}
          onClick={() => requestFixtureSwitch("aws")}
        >
          Use small AWS lab
        </button>
      </div>
      {pendingFixture && isAdmin ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p>
            Type <strong>{pendingFixture}</strong> to confirm switching the active dataset.
          </p>
          <input
            className="mt-2 w-full max-w-xs rounded border border-[var(--border)] bg-transparent px-2 py-1"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="rounded bg-[var(--accent)] px-3 py-1 text-white disabled:opacity-50"
              disabled={confirmText !== pendingFixture}
              onClick={confirmSwitch}
            >
              Continue
            </button>
            <button type="button" className="rounded border border-[var(--border)] px-3 py-1" onClick={() => setPendingFixture(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      <StepUpDialog
        open={stepUpOpen}
        title="Step-up authentication"
        onClose={() => setStepUpOpen(false)}
        onSuccess={() => {
          if (pendingFixture) load.mutate(pendingFixture);
        }}
      />
      {!isAdmin ? (
        <p className="text-sm text-amber-400">Viewer accounts cannot change the active fixture (403 on POST).</p>
      ) : null}
      {load.isPending ? <p className="text-sm text-[var(--muted)]">Switching snapshot…</p> : null}
      <EnterpriseKpiSection />
      <FindingsRiskSummary />
      <DashboardChartsRow />
      <RecentSecurityActivity isAdmin={isAdmin} />
      {load.isError ? (
        <p className="text-sm text-red-400">{load.error instanceof Error ? load.error.message : "Switch failed"}</p>
      ) : null}
      {load.data ? (
        <p className="text-sm text-emerald-400">
          Active data: {load.data.assets} assets — {load.data.misconfig_findings} misconfigs,{" "}
          {load.data.combo_findings} toxic combos.
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Assets"
          value={
            statsLoading && assets.data?.total == null
              ? "…"
              : (assets.data?.total ?? "—")
          }
        />
        <Stat
          label="Misconfigurations"
          value={
            statsLoading && misQuery.data?.total == null ? "…" : (misQuery.data?.total ?? 0)
          }
        />
        <Stat
          label="Toxic combinations"
          value={
            statsLoading && comboQuery.data?.total == null ? "…" : (comboQuery.data?.total ?? 0)
          }
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
      <div className="text-sm text-[var(--muted)]">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}