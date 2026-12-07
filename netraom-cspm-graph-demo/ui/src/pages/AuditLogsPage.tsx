import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useMe } from "@/hooks/useMe";
import { downloadCsv } from "@/lib/csvExport";
import { getMySecurityActivity, getSecurityEvents } from "@/lib/api";

export function AuditLogsPage() {
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const [since, setSince] = useState("30d");

  const adminLog = useQuery({
    queryKey: ["audit-admin", since],
    queryFn: () => getSecurityEvents({ since, limit: 80 }),
    enabled: isAdmin,
    retry: 0,
  });

  const myLog = useQuery({
    queryKey: ["audit-mine", since],
    queryFn: () => getMySecurityActivity(since),
    retry: 0,
  });

  const rows = isAdmin ? (adminLog.data?.items ?? []) : (myLog.data?.items ?? []);

  const exportCsv = () => {
    downloadCsv(
      `audit-${since}.csv`,
      rows.map((r) => ({
        ts: r.ts,
        event_type: r.event_type,
        severity: r.severity,
        username: r.username ?? "",
        detail: r.detail ?? "",
      })),
    );
  };

  return (
    <div className="space-y-6">
      <motionHeader>
        <h1 className="text-2xl font-semibold">Audit Logs</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {isAdmin
            ? "Administrative and security events from DynamoDB (cloud deploy)."
            : "Your sign-in and account activity only."}
        </p>
      </motionHeader>

      <div className="flex flex-wrap gap-2">
        {["7d", "30d", "90d"].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSince(s)}
            className={
              since === s
                ? "rounded-lg bg-[var(--accent)] px-3 py-1 text-sm text-slate-900"
                : "rounded-lg border border-[var(--border)] px-3 py-1 text-sm"
            }
          >
            Last {s}
          </button>
        ))}
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-3 py-1 text-sm"
          disabled={!rows.length}
          onClick={exportCsv}
        >
          Export CSV
        </button>
      </div>

      {adminLog.isError && isAdmin ? (
        <p className="text-sm text-amber-300">Full audit log requires cloud deploy with admin role.</p>
      ) : null}

      <section className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="p-3">Time</th>
              <th className="p-3">Event</th>
              <th className="p-3">Severity</th>
              <th className="p-3">User</th>
              <th className="p-3">Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-[var(--muted)]">
                  No events in this range yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={`${r.ts}-${r.event_type}`} className="border-b border-[var(--border)]/50">
                  <td className="p-3 whitespace-nowrap text-[var(--muted)]">
                    {new Date(r.ts).toLocaleString()}
                  </td>
                  <td className="p-3 font-medium">{r.event_type}</td>
                  <td className="p-3">{r.severity}</td>
                  <td className="p-3">{r.username ?? "—"}</td>
                  <td className="p-3 text-[var(--muted)]">{r.detail ?? ""}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function motionHeader({ children }: { children: React.ReactNode }) {
  return <header>{children}</header>;
}