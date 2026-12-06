import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getAssets, getFindings, loadDemo, type DemoFixture } from "@/lib/api";

export function DashboardPage() {
  const qc = useQueryClient();
  const assets = useQuery({ queryKey: ["assets", "summary"], queryFn: () => getAssets({ limit: 1, offset: 0 }) });

  const load = useMutation({
    mutationFn: (fixture: DemoFixture) => loadDemo(fixture),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-facets"] });
      qc.invalidateQueries({ queryKey: ["findings"] });
      qc.invalidateQueries({ queryKey: ["finding-facets"] });
      qc.invalidateQueries({ queryKey: ["learn-stats"] });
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

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">CSPM Trust Graph</h1>
      <p className="max-w-2xl text-[var(--muted)]">
        Enterprise CSPM scenarios: public API Gateway without auth, internet-facing ALB/NLB, public RDS,
        SSH paths to writable storage, and ~500-asset estate with repeated toxic combinations.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
      </div>
      {load.isPending ? (
        <p className="text-sm text-[var(--muted)]">Loading graph and running detections…</p>
      ) : null}
      {load.data ? (
        <p className="text-sm text-emerald-400">
          Loaded {load.data.assets} assets — {load.data.misconfig_findings} misconfigs,{" "}
          {load.data.combo_findings} toxic combos ({load.data.nodes} graph nodes).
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

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="text-sm text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-3xl font-semibold">{value}</div>
    </div>
  );
}
