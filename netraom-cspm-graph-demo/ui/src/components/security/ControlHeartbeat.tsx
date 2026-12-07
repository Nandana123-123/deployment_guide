import { useQuery } from "@tanstack/react-query";

import { getSecurityHeartbeat } from "@/lib/api";

const CELL: Record<string, string> = {
  pass: "bg-emerald-500/70",
  warn: "bg-amber-500",
  fail: "bg-red-500",
};

export function ControlHeartbeat() {
  const q = useQuery({ queryKey: ["security-heartbeat"], queryFn: getSecurityHeartbeat, refetchInterval: 120_000 });

  const cells = q.data?.cells ?? [];

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="text-sm font-medium text-[var(--muted)]">Control heartbeat</h2>
      <p className="mt-1 text-xs text-[var(--muted)]">Last 4 hours, one cell per 5 min</p>
      <div className="mt-3 flex flex-wrap gap-0.5">
        {cells.map((c, i) => (
          <div
            key={`${c.ts}-${i}`}
            title={`${c.label}: ${c.status}`}
            className={`h-4 w-2 rounded-sm ${CELL[c.status] ?? CELL.pass}`}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-3 text-[10px] text-[var(--muted)]">
        <span>Passing</span>
        <span>Warning</span>
        <span>Failing</span>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">
        Synthetic canary checks. A red cell means a control check failed at that time.
      </p>
    </section>
  );
}