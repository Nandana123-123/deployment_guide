import { useQuery } from "@tanstack/react-query";

import { getMySecurityActivity, getSecurityAlerts, getSecurityEvents } from "@/lib/api";

function mapSeverity(eventType: string, severity: string): "Info" | "Warning" | "Blocked" {
  if (eventType === "origin_forbidden" || eventType === "csrf_rejected") return "Blocked";
  if (severity === "high" || severity === "critical" || eventType === "honeytoken_access") return "Warning";
  return "Info";
}

const TAG: Record<string, string> = {
  Info: "bg-sky-500/20 text-sky-300",
  Warning: "bg-amber-500/20 text-amber-300",
  Blocked: "bg-red-500/20 text-red-300",
};

export function RecentSecurityActivity({ isAdmin }: { isAdmin: boolean }) {
  const mine = useQuery({ queryKey: ["security-my-activity"], queryFn: () => getMySecurityActivity("7d") });
  const admin = useQuery({
    queryKey: ["security-events-activity"],
    queryFn: () => getSecurityEvents({ since: "7d", limit: 15 }),
    enabled: isAdmin,
  });
  const alerts = useQuery({
    queryKey: ["security-alerts-activity"],
    queryFn: () => getSecurityAlerts("7d", 10),
    enabled: isAdmin,
  });

  const rows = [
    ...(mine.data?.items ?? []).map((e) => ({ ...e, source: "you" as const })),
    ...(isAdmin ? (admin.data?.items ?? []) : []),
    ...(isAdmin ? (alerts.data?.items ?? []) : []),
  ]
    .sort((a, b) => (b.ts ?? "").localeCompare(a.ts ?? ""))
    .slice(0, 12);

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="font-medium">Recent security activity</h2>
      <p className="mt-1 text-xs text-[var(--muted)]">Your account and admin events</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--muted)]">Sign in and use the app to populate activity.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--border)] text-sm">
          {rows.map((ev) => {
            const tag = mapSeverity(ev.event_type, ev.severity);
            const time = new Date(ev.ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
            return (
              <li key={`${ev.ts}-${ev.event_type}`} className="flex flex-wrap items-center gap-3 py-2">
                <span className="tabular-nums text-[var(--muted)]">{time}</span>
                <span className={`rounded px-2 py-0.5 text-xs ${TAG[tag]}`}>{tag}</span>
                <span>
                  {humanEvent(ev.event_type)}
                  {ev.detail ? ` — ${ev.detail}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function humanEvent(t: string): string {
  const m: Record<string, string> = {
    session_established: "Sign-in from a known device",
    honeytoken_access: "Honeytoken decoy triggered",
    fixture_switch: "Admin switched dataset after step-up",
    origin_forbidden: "Direct API request without origin header was rejected",
    control_health_pass: "Control health check passed",
  };
  return m[t] ?? t.replaceAll("_", " ");
}