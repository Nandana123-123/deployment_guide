import type { AreaScore } from "@/lib/api";

function barColor(value: number): string {
  if (value >= 70) return "bg-emerald-500";
  if (value >= 45) return "bg-amber-500";
  return "bg-red-500";
}

export function AreaBreakdownPanel({ areas, note }: { areas: AreaScore[]; note?: string }) {
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="text-sm font-medium text-[var(--muted)]">Score breakdown by area</h2>
      <ul className="mt-3 space-y-3">
        {areas.map((a) => (
          <li key={a.id}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{a.label}</span>
              <span className="tabular-nums text-[var(--muted)]">{a.value}/100</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
              <div className={`h-full ${barColor(a.value)}`} style={{ width: `${a.value}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {note ? <p className="mt-3 text-xs text-[var(--muted)]">{note}</p> : null}
    </section>
  );
}