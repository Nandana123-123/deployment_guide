import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { getInventoryFixtures, getInventoryPayload, type InventoryFixtureId } from "@/lib/api";
import { LearnNav } from "@/pages/learn/LearnNav";

export function InventoryPipelinePage() {
  const fixtures = useQuery({ queryKey: ["learn-inventory-fixtures"], queryFn: getInventoryFixtures });
  const [fixtureId, setFixtureId] = useState<InventoryFixtureId>("aws");
  const [previewLimit, setPreviewLimit] = useState(25);

  const payload = useQuery({
    queryKey: ["learn-inventory", fixtureId, previewLimit],
    queryFn: () => getInventoryPayload(fixtureId, previewLimit),
  });

  const pipeline = payload.data?.pipeline ?? fixtures.data?.pipeline ?? [];

  const singleBundle =
    payload.data && !("clouds" in payload.data) ? payload.data : undefined;

  const rawJson = useMemo(() => formatRaw(payload.data), [payload.data]);
  const normalizedJson = useMemo(() => formatNormalized(payload.data), [payload.data]);

  return (
    <div className="space-y-6">
      <LearnNav />
      <h1 className="text-2xl font-semibold">Inventory pipeline (raw → normalized)</h1>
      <p className="max-w-3xl text-sm text-[var(--muted)]">
        End-to-end teaching view: what collectors return from the cloud vs what the normalizer produces before{" "}
        <code className="text-xs">POST /demo/load</code> writes Neo4j + Postgres. Load the same fixture from Dashboard
        to see findings.
      </p>

      <div className="flex flex-wrap items-end gap-4">
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Fixture</span>
          <select
            className="rounded border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            value={fixtureId}
            onChange={(e) => setFixtureId(e.target.value as InventoryFixtureId)}
          >
            {(fixtures.data?.fixtures ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Normalized preview limit</span>
          <input
            type="number"
            min={5}
            max={100}
            className="w-24 rounded border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            value={previewLimit}
            onChange={(e) => setPreviewLimit(Number(e.target.value) || 25)}
          />
        </label>
        {payload.data?.load_fixture_key && (
          <p className="text-xs text-[var(--muted)]">
            Dashboard load key: <code>{payload.data.load_fixture_key}</code>
          </p>
        )}
      </div>

      {pipeline.length > 0 && (
        <ol className="flex flex-wrap gap-2 text-xs">
          {pipeline.map((s, i) => (
            <li key={s.stage} className="rounded-lg border border-[var(--border)] px-3 py-2">
              <span className="text-[var(--muted)]">{i + 1}.</span> {s.title}
            </li>
          ))}
        </ol>
      )}

      {fixtureId === "both" && payload.data && "clouds" in payload.data && (
        <div className="space-y-8">
          {payload.data.clouds.map((cloud) => (
            <div key={cloud.fixture_id} className="space-y-3">
              <h2 className="text-lg font-medium">{cloud.label}</h2>
              <div className="grid gap-4 lg:grid-cols-2">
                <JsonPanel title="Raw cloud inventory" json={JSON.stringify(cloud.raw, null, 2)} />
                <JsonPanel
                  title="Normalized trust graph bundle"
                  subtitle={previewSubtitle(cloud.normalized)}
                  json={JSON.stringify(cloud.normalized, null, 2)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {fixtureId !== "both" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <JsonPanel title="Raw cloud inventory" json={rawJson} loading={payload.isLoading} />
          <JsonPanel
            title="Normalized trust graph bundle"
            subtitle={previewSubtitle(singleBundle?.normalized)}
            json={normalizedJson}
            loading={payload.isLoading}
          />
        </div>
      )}

      {singleBundle?.raw &&
        "normalizer_notes" in singleBundle.raw &&
        Array.isArray(singleBundle.raw.normalizer_notes) && (
        <section className="rounded-xl border border-[var(--border)] p-4 text-sm">
          <h2 className="mb-2 font-medium">How raw maps to graph (this lab)</h2>
          <ul className="list-disc space-y-1 pl-5 text-[var(--muted)]">
            {(singleBundle.raw.normalizer_notes as string[]).map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function JsonPanel({
  title,
  subtitle,
  json,
  loading,
}: {
  title: string;
  subtitle?: string;
  json: string;
  loading?: boolean;
}) {
  return (
    <div className="flex min-h-[320px] flex-col rounded-xl border border-[var(--border)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="text-xs text-[var(--accent)] hover:underline"
          onClick={() => navigator.clipboard.writeText(json)}
        >
          Copy
        </button>
      </div>
      <pre className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--muted)]">
        {loading ? "Loading…" : json || "—"}
      </pre>
    </div>
  );
}

function previewSubtitle(normalized: Record<string, unknown> | undefined): string | undefined {
  const preview = normalized?._preview as { truncated?: boolean; totals?: Record<string, number> } | undefined;
  if (!preview?.totals) return undefined;
  const t = preview.totals;
  const parts = [`${t.assets ?? 0} assets`, `${t.nodes ?? 0} nodes`, `${t.edges ?? 0} edges`];
  return preview.truncated ? `Preview (totals: ${parts.join(", ")})` : parts.join(", ");
}

function formatRaw(data: Awaited<ReturnType<typeof getInventoryPayload>> | undefined): string {
  if (!data || "clouds" in data) return "";
  if (!data.raw) return "";
  return JSON.stringify(data.raw, null, 2);
}

function formatNormalized(data: Awaited<ReturnType<typeof getInventoryPayload>> | undefined): string {
  if (!data || "clouds" in data) return "";
  if (!data.normalized) return "";
  return JSON.stringify(data.normalized, null, 2);
}
