import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { LabTemplatePicker } from "@/components/LabTemplatePicker";
import { getCypherTemplates, runCypherLab, type CypherLabResult } from "@/lib/api";
import { LearnNav } from "@/pages/learn/LearnNav";

export function GraphLabPage() {
  const templates = useQuery({ queryKey: ["learn-cypher-templates"], queryFn: getCypherTemplates });
  const [cypher, setCypher] = useState("");
  const [result, setResult] = useState<CypherLabResult | null>(null);

  const run = useMutation({
    mutationFn: () => runCypherLab(cypher),
    onSuccess: (data) => setResult(data),
  });

  const columns = result?.columns ?? [];

  return (
    <div className="space-y-6">
      <LearnNav />
      <h1 className="text-2xl font-semibold">Graph & Cypher lab</h1>
      <p className="max-w-3xl text-sm text-[var(--muted)]">
        Read-only Cypher with tenant guard and automatic LIMIT. Load <strong>enterprise</strong> first for
        medium/advanced toxic-combo paths. Neo4j Browser:{" "}
        <a className="text-[var(--accent)] underline" href="http://localhost:7474" target="_blank" rel="noreferrer">
          localhost:7474
        </a>
        . Tenant: <code className="text-xs">{templates.data?.tenant_id ?? "…"}</code>
      </p>

      {templates.data?.templates && (
        <LabTemplatePicker
          templates={templates.data.templates}
          onPick={(t) => {
            setCypher(t.query);
            setResult(null);
          }}
        />
      )}

      <textarea
        className="h-56 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 font-mono text-xs"
        placeholder="MATCH (n:TrustGraphNode { tenant_id: '…' }) RETURN n LIMIT 25"
        value={cypher}
        onChange={(e) => setCypher(e.target.value)}
      />
      <button
        type="button"
        className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white disabled:opacity-50"
        disabled={run.isPending || !cypher.trim()}
        onClick={() => run.mutate()}
      >
        Run Cypher
      </button>
      {run.isError && (
        <p className="text-sm text-red-400">{run.error instanceof Error ? run.error.message : "Query failed"}</p>
      )}

      {result && (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <p className="border-b border-[var(--border)] px-4 py-2 text-xs text-[var(--muted)]">
            {result.row_count} row(s)
          </p>
          <table className="min-w-full text-xs">
            <thead>
              <tr className="text-left text-[var(--muted)]">
                {columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr key={i} className="border-t border-[var(--border)]">
                  {columns.map((c) => (
                    <td key={c} className="max-w-md truncate px-3 py-2 font-mono">
                      {typeof row[c] === "object" ? JSON.stringify(row[c]) : String(row[c] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="rounded-xl border border-[var(--border)] p-4 text-sm text-[var(--muted)]">
        <h2 className="mb-2 font-medium text-[var(--foreground)]">Schema cheat sheet</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>TrustGraphNode</code>: tenant_id, node_id, kind, name, resource_type, props (JSON string)
          </li>
          <li>
            <code>TRUST_EDGE</code>: property <code>kind</code> — allows_ingress, has_sg, attached_to, can_write,
            deploys, serves, exposes
          </li>
        </ul>
      </section>
    </div>
  );
}
