import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Scatter, ScatterChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from "recharts";

import { postSecuritySimulate, type SimulateFix, type SimulateResult } from "@/lib/api";

const SEV_CLASS: Record<string, string> = {
  critical: "bg-red-500/20 text-red-300",
  high: "bg-orange-500/20 text-orange-300",
  medium: "bg-yellow-500/20 text-yellow-200",
};

export function WhatIfPanel({
  fixture,
  baseScore,
  onResult,
}: {
  fixture: string;
  baseScore: number;
  onResult: (r: SimulateResult | null) => void;
}) {
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<"fixes" | "plan">("fixes");

  const catalog = useQuery({
    queryKey: ["simulate-catalog", fixture],
    queryFn: () => postSecuritySimulate(fixture, []),
  });

  const sim = useMutation({
    mutationFn: (fixIds: string[]) => postSecuritySimulate(fixture, fixIds),
    onSuccess: (data) => onResult(data),
  });

  const fixes = sim.data?.fixes ?? catalog.data?.fixes ?? [];

  const toggle = (id: string) => {
    const next = new Set(applied);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setApplied(next);
    const ids = [...next];
    if (ids.length === 0) {
      onResult(null);
      sim.reset();
      return;
    }
    sim.mutate(ids);
  };

  const scatterData = fixes.map((f: SimulateFix) => ({
    name: f.id,
    effort: f.effort ?? 3,
    impact: f.points,
    title: f.title,
  }));

  const summary =
    applied.size === 0
      ? "none applied"
      : `${applied.size} applied, score ${sim.data?.projected_score ?? baseScore}`;

  return (
    <section id="what-if" className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-[var(--muted)]">What-if: fix impact</h2>
        <span className="text-xs text-[var(--muted)]">{summary}</span>
      </div>
      <div className="mb-3 flex gap-2">
        <TabBtn active={tab === "fixes"} onClick={() => setTab("fixes")}>
          Fixes
        </TabBtn>
        <TabBtn active={tab === "plan"} onClick={() => setTab("plan")}>
          Plan
        </TabBtn>
      </div>
      {tab === "fixes" ? (
        <ul className="space-y-2">
          {fixes.map((fix) => {
            const isOn = applied.has(fix.id);
            return (
              <li
                key={fix.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)]/70 px-3 py-2 text-sm"
              >
                <span className={`rounded px-1.5 text-[10px] uppercase ${SEV_CLASS[fix.severity] ?? ""}`}>
                  {fix.severity}
                </span>
                <span className="min-w-0 flex-1">{fix.title}</span>
                <span className="text-xs text-emerald-400">+{fix.points}</span>
                <span className="text-xs text-[var(--muted)]">{fix.area}</span>
                <button
                  type="button"
                  className={
                    isOn
                      ? "rounded border border-emerald-500/50 px-2 py-0.5 text-xs text-emerald-300"
                      : "rounded bg-[var(--accent)] px-2 py-0.5 text-xs text-white"
                  }
                  onClick={() => toggle(fix.id)}
                  disabled={sim.isPending}
                >
                  {isOn ? "Applied (undo)" : "Preview fix"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
            <XAxis type="number" dataKey="effort" name="Effort" domain={[0, 5]} tick={{ fontSize: 11 }} />
            <YAxis type="number" dataKey="impact" name="Points" tick={{ fontSize: 11 }} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} formatter={(_, __, p) => (p?.payload as { title?: string })?.title} />
            <Scatter data={scatterData} fill="#38bdf8" />
          </ScatterChart>
        </ResponsiveContainer>
      )}
      <p className="mt-3 text-xs text-[var(--muted)]">Preview only. Nothing is changed in your account.</p>
    </section>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "rounded-lg bg-[var(--accent)] px-2 py-1 text-xs text-white"
          : "rounded-lg border border-[var(--border)] px-2 py-1 text-xs"
      }
    >
      {children}
    </button>
  );
}