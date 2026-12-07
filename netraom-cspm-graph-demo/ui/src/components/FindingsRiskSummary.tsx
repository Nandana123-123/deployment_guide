import { useQuery } from "@tanstack/react-query";

import { getFindingFacets } from "@/lib/api";

const ORDER = ["critical", "high", "medium", "low", "info"] as const;
const COLORS: Record<string, string> = {
  critical: "bg-red-500/80",
  high: "bg-orange-500/80",
  medium: "bg-yellow-500/80",
  low: "bg-green-500/70",
  info: "bg-slate-500/70",
};

export function FindingsRiskSummary() {
  const facets = useQuery({ queryKey: ["finding-facets-all"], queryFn: () => getFindingFacets() });
  const bySev = facets.data?.by_severity ?? {};
  const total = facets.data?.total ?? 0;
  if (!total) return null;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="mb-2 flex justify-between text-sm">
        <span className="font-medium">Risk distribution ({total} findings)</span>
        <span className="text-[var(--muted)]">From loaded snapshot</span>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-[var(--border)]">
        {ORDER.map((sev) => {
          const n = bySev[sev] ?? 0;
          if (!n) return null;
          const pct = (n / total) * 100;
          return (
            <div
              key={sev}
              className={COLORS[sev]}
              style={{ width: `${pct}%` }}
              title={`${sev}: ${n}`}
            />
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-[var(--muted)]">
        {ORDER.map((sev) =>
          bySev[sev] ? (
            <span key={sev}>
              <span className={`mr-1 inline-block h-2 w-2 rounded-full ${COLORS[sev]}`} />
              {sev} {bySev[sev]}
            </span>
          ) : null,
        )}
      </div>
    </section>
  );
}