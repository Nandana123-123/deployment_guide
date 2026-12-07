import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { getPostureHistory } from "@/lib/api";

export function PostureTimeMachine({ fixture, currentScore }: { fixture: string; currentScore: number }) {
  const [dayIndex, setDayIndex] = useState(6);
  const q = useQuery({
    queryKey: ["posture-history", fixture],
    queryFn: () => getPostureHistory(fixture),
  });

  const series = q.data?.series ?? [];
  const selected = series[dayIndex];
  const displayScore = selected?.score ?? currentScore;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <h2 className="text-sm font-medium text-[var(--muted)]">Posture over time</h2>
        <span className="text-xs text-[var(--muted)]">
          {selected?.label ?? "Today"}: score {displayScore}
        </span>
      </div>
      <div className="flex items-end justify-between gap-1 h-24">
        {series.map((d, i) => (
          <button
            key={d.date}
            type="button"
            className="flex flex-1 flex-col items-center gap-1"
            onClick={() => setDayIndex(i)}
          >
            <span className="text-[10px] tabular-nums text-[var(--muted)]">{d.score}</span>
            <div
              className="w-full max-w-[2rem] rounded-t bg-sky-500"
              style={{
                height: `${Math.max(8, d.score)}%`,
                opacity: i === dayIndex ? 1 : 0.35,
              }}
            />
            <span className="text-[10px] text-[var(--muted)]">{d.label}</span>
          </button>
        ))}
      </div>
      {series.length > 1 ? (
        <input
          type="range"
          min={0}
          max={series.length - 1}
          value={dayIndex}
          onChange={(e) => setDayIndex(Number(e.target.value))}
          className="mt-3 w-full"
          aria-label="Select day"
        />
      ) : null}
      <p className="mt-2 text-xs text-[var(--muted)]">
        Saved score per day when deployed with DynamoDB; earlier days may be trend-filled for demo.
      </p>
    </section>
  );
}