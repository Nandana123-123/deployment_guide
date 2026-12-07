import { useQuery } from "@tanstack/react-query";

import { getMySecurityActivity, getSecurityUsage } from "@/lib/api";

export function MyActivityPanel() {
  const usage = useQuery({ queryKey: ["security-usage"], queryFn: getSecurityUsage, refetchInterval: 60_000 });
  const q = useQuery({
    queryKey: ["security-my-activity"],
    queryFn: () => getMySecurityActivity("30d"),
  });

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="mb-2 font-medium">Your sign-in &amp; account activity</h2>
      {usage.data ? (
        <p className="mb-3 text-xs text-[var(--muted)]">
          API usage this minute:{" "}
          <strong className="text-[var(--foreground)]">
            {usage.data.requests_this_minute}/{usage.data.limit_per_minute}
          </strong>{" "}
          (velocity limiter flags abuse above the limit)
        </p>
      ) : null}
      <p className="mb-3 text-xs text-[var(--muted)]">
        Events tied to your username only — no passwords or tokens are stored.
      </p>
      {q.isLoading ? (
        <p className="text-sm text-[var(--muted)]">Loading…</p>
      ) : q.isError ? (
        <p className="text-sm text-[var(--muted)]">Sign in on the cloud site to see audit history.</p>
      ) : q.data?.items.length ? (
        <ul className="divide-y divide-[var(--border)] text-sm">
          {q.data.items.map((ev) => (
            <li key={`${ev.ts}-${ev.event_type}`} className="flex flex-wrap gap-2 py-2">
              <span className="text-[var(--muted)]">{new Date(ev.ts).toLocaleString()}</span>
              <span>{ev.event_type}</span>
              {ev.detail ? <span className="text-[var(--muted)]">{ev.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted)]">No events yet — activity appears after you sign in.</p>
      )}
    </section>
  );
}