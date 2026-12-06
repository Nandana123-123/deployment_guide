import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixtures });
  const assets = useQuery({ queryKey: ["assets", "summary"], queryFn: () => getAssets({ limit: 1, offset: 0 }) });
  const isAdmin = me.data?.role === "admin";

  const load = useMutation({
    mutationFn: (fixture: DemoFixture) => loadDemo(fixture),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-facets"] });
      qc.invalidateQueries({ queryKey: ["findings"] });
      qc.invalidateQueries({ queryKey: ["finding-facets"] });
      qc.invalidateQueries({ queryKey: ["fixtures"] });
    },
  });

  const misQuery = useQuery({
    queryKey: ["findings-count-cspm"],
    queryFn: () => getFindings({ source: "cspm", limit: 1, offset: 0 }),
  });
  const comboQuery = useQuery({
    queryKey: ["findings-count-combo"],
    queryFn: () => getFindings({ source: "toxic-combo", limit: 1, offset: 0 }),
  });
  const mis = misQuery.data?.total ?? 0;
  const combo = comboQuery.data?.total ?? 0;
  const active = fixtures.data?.active_fixture ?? "aws";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">CSPM Trust Graph</h1>
      <p className="max-w-2xl text-[var(--muted)]">
        Cloud snapshots (synthetic only). Switch between the small AWS lab and the ~500-asset enterprise
        estate. Switching is <strong>admin-only</strong>; viewers can still read inventory and findings.
      </p>
      <p className="text-sm text-[var(--muted)]">
        Signed in as <strong>{me.data?.username ?? "…"}</strong> · role <strong>{me.data?.role ?? "…"}</strong> ·
        active fixture <strong>{active}</strong>
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          disabled={load.isPending || !isAdmin}
          onClick={() => load.mutate("enterprise")}
        >
          Use enterprise (~500 assets)
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50"
          disabled={load.isPending || !isAdmin}
          onClick={() => load.mutate("aws")}
        >
          Use small AWS lab
        </button>
      </div>
      {!isAdmin ? (
        <p className="text-sm text-amber-400">Viewer accounts cannot change the active fixture (403 on POST).</p>
      ) : null}
      {load.isPending ? <p className="text-sm text-[var(--muted)]">Switching snapshot…</p> : null}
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
        <Stat label="Assets" value={assets.data?.total ?? "—"} />
        <Stat label="Misconfigurations" value={mis} />
        <Stat label="Toxic combinations" value={combo} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
      <div className="text-sm text-[var(--muted)]">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}