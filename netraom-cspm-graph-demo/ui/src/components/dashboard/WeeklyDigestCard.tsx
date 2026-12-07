import { useQuery } from "@tanstack/react-query";

import { getFixturesManifest, getWeeklyDigest } from "@/lib/api";

export function WeeklyDigestCard() {
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixturesManifest });
  const active = fixtures.data?.active_fixture ?? "aws";
  const digest = useQuery({
    queryKey: ["weekly-digest", active],
    queryFn: () => getWeeklyDigest(active),
    enabled: fixtures.isSuccess || fixtures.isError,
  });

  if (digest.isLoading || digest.isFetching || !digest.data) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 animate-pulse">
        <div className="h-4 w-40 rounded bg-white/10" />
      </section>
    );
  }
  if (digest.isError) return null;

  const d = digest.data;
  const fixes = d.top_fixes ?? [];
  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="text-sm font-medium text-[var(--muted)]">This week</h2>
      <p className="mt-2 text-sm">{d.summary ?? "Weekly digest unavailable."}</p>
      <ul className="mt-2 text-xs text-[var(--muted)]">
        {fixes.map((f) => (
          <li key={f.id}>
            Quick win: {f.title} (+{f.points} pts)
          </li>
        ))}
      </ul>
    </section>
  );
}