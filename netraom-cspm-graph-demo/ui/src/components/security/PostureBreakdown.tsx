import type { SecurityPosture } from "@/lib/api";

export function PostureBreakdown({ posture }: { posture: SecurityPosture }) {
  if (!posture.breakdown?.length) return null;

  return (
    <details className="mt-3 text-xs text-[var(--muted)]">
      <summary className="cursor-pointer text-[var(--foreground)]">Score breakdown</summary>
      <ul className="mt-2 space-y-1">
        {posture.breakdown.map((row) => (
          <li key={row.factor} className="flex justify-between gap-2">
            <span>
              {row.factor} <span className="text-[var(--muted)]">({row.detail})</span>
            </span>
            <span className="tabular-nums">{row.impact}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}