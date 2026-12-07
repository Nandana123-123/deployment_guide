import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { getSecurityIdentities, type SecurityIdentity } from "@/lib/api";

const RISK: Record<string, string> = {
  low: "text-emerald-400",
  high: "text-amber-400",
  critical: "text-red-400",
};

export function IdentityBlastRadius() {
  const [selected, setSelected] = useState<SecurityIdentity | null>(null);
  const q = useQuery({ queryKey: ["security-identities"], queryFn: getSecurityIdentities });

  const items = q.data?.items ?? [];

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="text-sm font-medium text-[var(--muted)]">Identity blast radius</h2>
      <p className="mt-1 text-xs text-[var(--muted)]">Click an identity (synthetic demo)</p>
      <ul className="mt-3 space-y-2">
        {items.map((id) => (
          <li key={id.id}>
            <button
              type="button"
              onClick={() => setSelected(id)}
              className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                selected?.id === id.id ? "border-violet-500 ring-1 ring-violet-500/50" : "border-[var(--border)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{id.name}</span>
                <span className={`text-xs uppercase ${RISK[id.risk] ?? ""}`}>{id.risk}</span>
              </div>
              <div className="text-xs text-[var(--muted)]">
                {id.type} · reaches {id.reaches}
              </div>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-lg border border-[var(--border)]/60 bg-black/10 p-3 text-sm text-[var(--muted)]">
        {selected ? selected.detail : "Select an identity to see what it could reach if its credentials were stolen."}
      </div>
    </section>
  );
}