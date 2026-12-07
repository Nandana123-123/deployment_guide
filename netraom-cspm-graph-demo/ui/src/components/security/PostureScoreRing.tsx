import { PostureBreakdown } from "@/components/security/PostureBreakdown";
import type { SecurityPosture } from "@/lib/api";

function ringColor(score: number, grade: string): string {
  if (score >= 70) return "#22c55e";
  if (score >= 60) return "#f59e0b";
  return grade === "F" || score < 60 ? "#ef4444" : "#f97316";
}

export function PostureScoreRing({ posture }: { posture: SecurityPosture }) {
  const color = ringColor(posture.score, posture.grade);
  const r = 44;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, posture.score));
  const dash = Math.max(pct > 0 ? c * 0.06 : 0, (pct / 100) * c);

  return (
    <div className="flex items-center gap-6">
      <svg width="120" height="120" className="-rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#1f2937" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={`${dash} ${c}`}
          strokeLinecap="round"
        />
      </svg>
      <div>
        <div className="text-3xl font-bold tabular-nums" style={{ color }}>
          {posture.score}
        </div>
        <div className="text-sm text-[var(--muted)]">
          Posture grade <strong className="text-[var(--foreground)]">{posture.grade}</strong>
        </div>
        <ul className="mt-2 text-xs text-[var(--muted)]">
          <li>
            Critical {posture.critical} · High {posture.high} · Medium {posture.medium}
          </li>
        </ul>
        <PostureBreakdown posture={posture} />
      </div>
    </div>
  );
}