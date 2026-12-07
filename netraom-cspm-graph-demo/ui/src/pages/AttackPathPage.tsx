import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { GraphCanvas } from "@/components/GraphCanvas";
import { SeverityBadge } from "@/components/SeverityBadge";
import { getFindingPath, getFindings } from "@/lib/api";

export function AttackPathPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [severity, setSeverity] = useState("");

  const list = useQuery({
    queryKey: ["attack-paths", severity],
    queryFn: () =>
      getFindings({
        source: "toxic-combo",
        limit: 40,
        offset: 0,
        severity: severity || undefined,
        sort: "severity",
        order: "asc",
      }),
  });

  const pathQ = useQuery({
    queryKey: ["attack-path-detail", selected],
    queryFn: () => getFindingPath(selected!),
    enabled: Boolean(selected),
  });

  return (
    <div className="space-y-6">
      <motionHeader>
        <h1 className="text-2xl font-semibold">Attack Path Analysis</h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
          Toxic combinations and graph connectivity from the snapshot. Paths show <strong>potential</strong> reachability,
          not verified exploitability.
        </p>
      </motionHeader>

      <div className="flex flex-wrap gap-2">
        {["", "critical", "high", "medium"].map((s) => (
          <button
            key={s || "all"}
            type="button"
            onClick={() => setSeverity(s)}
            className={
              severity === s
                ? "rounded-lg bg-[var(--accent)] px-3 py-1 text-sm text-slate-900"
                : "rounded-lg border border-[var(--border)] px-3 py-1 text-sm"
            }
          >
            {s || "All severities"}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm"
        disabled={list.isLoading}
        onClick={() => void list.refetch()}
      >
        Refresh list
      </button>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h2 className="mb-3 text-sm font-medium text-[var(--muted)]">
            Toxic combinations ({list.data?.total ?? 0})
          </h2>
          <ul className="max-h-[420px] space-y-2 overflow-auto text-sm">
            {(list.data?.items ?? []).map((f) => (
              <li key={f.fingerprint}>
                <button
                  type="button"
                  className={`w-full rounded-lg border px-3 py-2 text-left ${
                    selected === f.fingerprint ? "border-cyan-500/50 bg-cyan-500/10" : "border-[var(--border)]"
                  }`}
                  onClick={() => setSelected(f.fingerprint)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={f.severity} />
                    <span className="font-medium">{f.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)] line-clamp-2">{f.description}</p>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          {selected && pathQ.data ? (
            <>
              <motionPanel>
                <h3 className="font-medium">Path explanation</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {pathQ.data.description ?? "Connected misconfigurations increase blast radius along this path."}
                </p>
                <p className="mt-2 text-xs text-amber-300/90">
                  Remediation: remove public exposure, tighten IAM, and break dangerous edges shown in red.
                </p>
                <Link to="/trust-graph" className="mt-2 inline-block text-sm text-[var(--accent)]">
                  Open Trust Graph →
                </Link>
              </motionPanel>
              <GraphCanvas
                nodes={pathQ.data.nodes}
                edges={pathQ.data.path_edges?.length ? pathQ.data.path_edges : pathQ.data.edges}
                highlightEdgeIds={new Set((pathQ.data.path_edges ?? []).map((e) => e.edge_id))}
              />
            </>
          ) : (
            <p className="text-sm text-[var(--muted)]">Select a toxic combination to visualize its path.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function motionHeader({ children }: { children: React.ReactNode }) {
  return <header>{children}</header>;
}

function motionPanel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">{children}</div>;
}