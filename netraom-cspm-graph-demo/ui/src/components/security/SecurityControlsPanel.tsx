import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, MinusCircle } from "lucide-react";

import { FeatureStatusBadge } from "@/components/FeatureStatusBadge";
import { getControlEvidence, getSecurityControls, type SecurityControl } from "@/lib/api";

function StatusIcon({ status }: { status: SecurityControl["status"] }) {
  if (status === "active") return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
  if (status === "disabled" || status === "inactive")
    return <MinusCircle className="h-4 w-4 text-slate-500" />;
  return <Circle className="h-4 w-4 text-amber-400" />;
}

export function SecurityControlsPanel() {
  const [framework, setFramework] = useState("");
  const [evidence, setEvidence] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState("");

  const q = useQuery({ queryKey: ["security-controls"], queryFn: getSecurityControls });
  const controls = q.data?.controls ?? [];

  const frameworks = useMemo(() => {
    const set = new Set<string>();
    for (const c of controls) {
      for (const f of c.frameworks ?? []) {
        const head = f.split(" ")[0] ?? f;
        if (head.startsWith("NIST")) set.add("NIST");
        if (head.startsWith("SOC")) set.add("SOC2");
      }
    }
    return [...set].sort();
  }, [controls]);

  const visible = controls.filter((c) => {
    if (!framework) return true;
    return (c.frameworks ?? []).some((f) => f.toUpperCase().includes(framework));
  });

  const openEvidence = async (id: string) => {
    setEvidence(id);
    try {
      const data = await getControlEvidence(id);
      setEvidenceText(`SHA-256: ${data.sha256}\nGenerated: ${data.generated_at}\n\n${JSON.stringify(data.checks, null, 2)}`);
    } catch {
      setEvidenceText("Evidence available after cloud redeploy with the evidence endpoint.");
    }
  };

  if (q.isLoading) {
    return <p className="text-sm text-[var(--muted)]">Loading platform controls…</p>;
  }
  if (q.isError) {
    return (
      <p className="text-sm text-[var(--muted)]">Controls list available on the cloud deployment.</p>
    );
  }

  const data = q.data!;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">Platform security controls</h2>
        <span className="text-xs text-[var(--muted)]">
          {data.active_count} active · {data.controls.length} tracked
        </span>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {["", "NIST", "SOC2"].map((f) => (
          <button
            key={f || "all"}
            type="button"
            className={
              framework === f
                ? "rounded-lg bg-[var(--accent)] px-2 py-1 text-xs text-white"
                : "rounded-lg border border-[var(--border)] px-2 py-1 text-xs"
            }
            onClick={() => setFramework(f)}
          >
            {f || "All"}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No controls match this filter.</p>
      ) : (
        <ul className="space-y-2">
          {visible.map((c) => (
            <li
              key={c.id}
              className="flex gap-3 rounded-lg border border-[var(--border)]/60 bg-black/10 px-3 py-2 text-sm"
            >
              <StatusIcon status={c.status} />
              <div className="min-w-0 flex-1">
                <button type="button" className="text-left" onClick={() => void openEvidence(c.id)}>
                  <div className="font-medium">{c.name}</div>
                </button>
                <div className="text-xs text-[var(--muted)]">{c.detail}</div>
                {c.frameworks?.length ? (
                  <div className="mt-1 text-[10px] uppercase tracking-wide text-sky-400/80">
                    {c.frameworks.join(" | ")}
                  </div>
                ) : null}
              </div>
              <FeatureStatusBadge rollout={c.rollout} />
            </li>
          ))}
        </ul>
      )}
      {evidence ? (
        <dialog open className="mt-4 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-xs">
          <p className="font-medium">Evidence locker — {evidence}</p>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap">{evidenceText}</pre>
          <button type="button" className="mt-2 text-[var(--accent)]" onClick={() => setEvidence(null)}>
            Close
          </button>
        </dialog>
      ) : null}
    </section>
  );
}