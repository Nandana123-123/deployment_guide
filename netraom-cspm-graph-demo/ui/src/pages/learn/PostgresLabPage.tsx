import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { LabTemplatePicker } from "@/components/LabTemplatePicker";
import { getPostgresSample, getPostgresSchema, getSqlTemplates, runSqlLab, type SqlLabResult } from "@/lib/api";
import { LearnNav } from "@/pages/learn/LearnNav";

const DEFAULT_SQL = `SELECT display_name, resource_type, cloud, is_internet_exposed
FROM assets
ORDER BY is_internet_exposed DESC NULLS LAST
LIMIT 20`;

export function PostgresLabPage() {
  const [table, setTable] = useState<"assets" | "findings">("findings");
  const [sql, setSql] = useState(DEFAULT_SQL);
  const [result, setResult] = useState<SqlLabResult | null>(null);

  const schema = useQuery({ queryKey: ["learn-pg-schema"], queryFn: getPostgresSchema });
  const sqlTemplates = useQuery({ queryKey: ["learn-sql-templates"], queryFn: getSqlTemplates });
  const sample = useQuery({
    queryKey: ["learn-pg-sample", table],
    queryFn: () => getPostgresSample(table, 10),
  });

  const run = useMutation({
    mutationFn: () => runSqlLab(sql),
    onSuccess: (data) => setResult(data),
  });

  const columns = result?.columns ?? [];

  return (
    <div className="space-y-6">
      <LearnNav />
      <h1 className="text-2xl font-semibold">Postgres lab</h1>
      <p className="max-w-3xl text-sm text-[var(--muted)]">
        SELECT-only queries (same guard as the API). For a full SQL IDE use{" "}
        <a
          className="text-[var(--accent)] underline"
          href="http://localhost:8081/?pgsql=postgres&username=student&db=cspm_demo"
          target="_blank"
          rel="noreferrer"
        >
          Adminer (PostgreSQL)
        </a>{" "}
        — System <strong>PostgreSQL</strong>, Server <code>postgres</code>, password <code>student</code>. Use{" "}
        <code>localhost:5433</code> only for psql on your Mac, not in Adminer. Load <strong>enterprise</strong> on Dashboard for medium/advanced
        findings.
      </p>

      {sqlTemplates.data?.templates && (
        <LabTemplatePicker
          templates={sqlTemplates.data.templates}
          onPick={(t) => {
            setSql(t.query);
            setResult(null);
          }}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {schema.data?.tables.map((t) => (
            <div key={t.name} className="rounded-xl border border-[var(--border)] p-4">
              <h2 className="font-medium">
                <code>{t.name}</code>
              </h2>
              <p className="mt-1 text-xs text-[var(--muted)]">{t.purpose}</p>
              <ul className="mt-2 space-y-1 text-xs font-mono text-[var(--muted)]">
                {t.columns.map((c) => (
                  <li key={c.name}>
                    {c.name} <span className="opacity-70">({c.type})</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <label className="text-sm text-[var(--muted)]">Sample rows</label>
            <select
              className="rounded border border-[var(--border)] bg-transparent px-2 py-1 text-sm"
              value={table}
              onChange={(e) => setTable(e.target.value as "assets" | "findings")}
            >
              <option value="assets">assets</option>
              <option value="findings">findings</option>
            </select>
          </div>
          {sample.data && (
            <pre className="max-h-48 overflow-auto rounded-xl border border-[var(--border)] p-3 text-xs">
              {JSON.stringify(sample.data.rows, null, 2)}
            </pre>
          )}

          <label className="block text-sm font-medium">SQL (SELECT only)</label>
          <textarea
            className="h-40 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 font-mono text-xs"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
          />
          <button
            type="button"
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white disabled:opacity-50"
            disabled={run.isPending}
            onClick={() => run.mutate()}
          >
            Run query
          </button>
          {run.isError && (
            <p className="text-sm text-red-400">{run.error instanceof Error ? run.error.message : "Query failed"}</p>
          )}
        </div>
      </div>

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
                    <td key={c} className="max-w-xs truncate px-3 py-2 font-mono">
                      {formatCell(row[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
