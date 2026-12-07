import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { FindingsRiskSummary } from "@/components/FindingsRiskSummary";
import { GraphCanvas } from "@/components/GraphCanvas";
import { DataTable, type Column } from "@/components/DataTable";
import { FilterChip } from "@/components/FilterChip";
import { SeverityBadge } from "@/components/SeverityBadge";
import { SortSelect } from "@/components/SortSelect";
import {
  assetRouteId,
  getAssetByGraphNode,
  getFindingFacets,
  getFindingPath,
  getFindings,
  type Finding,
  type FindingSort,
} from "@/lib/api";
import { downloadCsv } from "@/lib/csvExport";
import { SEVERITY_FILTERS } from "@/lib/filters";

const PAGE = 50;

export function FindingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selected, setSelected] = useState<string | null>(null);

  const tab = (searchParams.get("tab") ?? "toxic-combo") as "cspm" | "toxic-combo";
  const severity = searchParams.get("severity") ?? "all";
  const ruleId = searchParams.get("rule") ?? "";
  const q = searchParams.get("q") ?? "";
  const sort = (searchParams.get("sort") ?? "severity") as FindingSort;
  const order = (searchParams.get("order") ?? "asc") as "asc" | "desc";
  const offset = Number(searchParams.get("offset") ?? "0");

  const facets = useQuery({
    queryKey: ["finding-facets", tab],
    queryFn: () => getFindingFacets(tab),
  });

  const listQuery = useQuery({
    queryKey: ["findings", tab, severity, ruleId, q, sort, order, offset],
    queryFn: () =>
      getFindings({
        source: tab,
        limit: PAGE,
        offset,
        q: q || undefined,
        severity,
        rule_id: ruleId || undefined,
        sort,
        order,
      }),
  });

  const pathQ = useQuery({
    queryKey: ["finding-path", selected],
    queryFn: () => getFindingPath(selected!),
    enabled: Boolean(selected),
  });

  const patchParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!("offset" in patch)) next.set("offset", "0");
    setSearchParams(next);
  };

  const columns = useMemo<Column<Finding>[]>(
    () => [
      { key: "sev", header: "Severity", render: (r) => <SeverityBadge severity={r.severity} /> },
      {
        key: "title",
        header: "Alert",
        render: (r) => (
          <div>
            <div className="font-medium">{r.title}</div>
            {r.related_assets?.[0] ? (
              <div className="text-xs text-[var(--muted)]">{r.related_assets[0].display_name}</div>
            ) : null}
          </div>
        ),
      },
      { key: "rule", header: "Rule", render: (r) => <code className="text-xs">{r.rule_id}</code> },
    ],
    [],
  );

  const highlightNodes = useMemo(
    () => new Set(pathQ.data?.node_ids ?? []),
    [pathQ.data?.node_ids],
  );
  const highlightEdges = useMemo(
    () => new Set((pathQ.data?.edges ?? []).map((e) => e.edge_id)),
    [pathQ.data?.edges],
  );

  const onGraphNodeClick = async (nodeId: string) => {
    try {
      const asset = await getAssetByGraphNode(nodeId);
      navigate(`/assets/${assetRouteId(asset)}`);
    } catch {
      /* external / network-only nodes */
    }
  };

  const total = listQuery.data?.total ?? 0;
  const sevCounts = facets.data?.by_severity ?? {};

  return (
    <div className="space-y-5">
      <FindingsRiskSummary />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Findings & alerts</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Filter by severity and rule; sort to review critical paths first.
          </p>
        </div>
        <SortSelect
          label="Sort"
          value={`${sort}:${order}`}
          options={[
            { value: "severity:asc", label: "Severity (critical first)" },
            { value: "severity:desc", label: "Severity (low first)" },
            { value: "title:asc", label: "Title A→Z" },
            { value: "rule:asc", label: "Rule ID A→Z" },
          ]}
          onChange={(v) => {
            const [s, o] = v.split(":");
            patchParams({ sort: s, order: o });
          }}
        />
      </div>

      <div className="flex gap-2">
        {(["cspm", "toxic-combo"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`rounded-lg px-3 py-1.5 text-sm ${tab === t ? "bg-[var(--accent)] text-white" : "border border-[var(--border)]"}`}
            onClick={() => {
              setSelected(null);
              patchParams({ tab: t, rule: null, severity: null, offset: "0" });
            }}
          >
            {t === "cspm" ? "Misconfigurations" : "Toxic combinations"}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Severity</div>
        <div className="flex flex-wrap gap-2">
          {SEVERITY_FILTERS.map((s) => (
            <FilterChip
              key={s.id}
              label={s.label}
              count={s.id === "all" ? facets.data?.total : sevCounts[s.id]}
              active={severity === s.id}
              onClick={() => patchParams({ severity: s.id === "all" ? null : s.id })}
            />
          ))}
        </div>
        {facets.data?.top_rules?.length ? (
          <>
            <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Top rules</div>
            <div className="flex flex-wrap gap-2">
              <FilterChip label="All rules" active={!ruleId} onClick={() => patchParams({ rule: null })} />
              {facets.data.top_rules.map((r) => (
                <FilterChip
                  key={r.rule_id}
                  label={r.rule_id.replace(/_/g, " ")}
                  count={r.count}
                  active={ruleId === r.rule_id}
                  onClick={() => patchParams({ rule: ruleId === r.rule_id ? null : r.rule_id })}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          className="min-w-[240px] flex-1 max-w-md rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
          placeholder="Search alert title or rule…"
          data-global-search="true"
          value={q}
          onChange={(e) => patchParams({ q: e.target.value || null })}
        />
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
          disabled={!listQuery.data?.items.length}
          onClick={() =>
            listQuery.data &&
            downloadCsv(
              `findings-${tab}.csv`,
              listQuery.data.items.map((f) => ({
                fingerprint: f.fingerprint,
                severity: f.severity,
                rule_id: f.rule_id,
                title: f.title,
                source: f.source,
              })),
            )
          }
        >
          Export CSV (page)
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-sm text-[var(--muted)]">{total} alerts</p>
          {listQuery.data ? (
            <DataTable
              columns={columns}
              rows={listQuery.data.items}
              onRowClick={(row) => setSelected(row.fingerprint)}
            />
          ) : null}
          {total > PAGE ? (
            <div className="mt-2 flex gap-2 text-sm">
              <button
                type="button"
                className="rounded border border-[var(--border)] px-2 py-1 disabled:opacity-40"
                disabled={offset === 0}
                onClick={() => patchParams({ offset: String(Math.max(0, offset - PAGE)) })}
              >
                Previous
              </button>
              <button
                type="button"
                className="rounded border border-[var(--border)] px-2 py-1 disabled:opacity-40"
                disabled={offset + PAGE >= total}
                onClick={() => patchParams({ offset: String(offset + PAGE) })}
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          {selected && pathQ.data ? (
            <>
              <div>
                <SeverityBadge severity={pathQ.data.source === "toxic-combo" ? "critical" : "high"} />
                <h2 className="mt-2 font-medium">{pathQ.data.title}</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">{pathQ.data.description}</p>
              </div>
              {pathQ.data.related_assets?.length ? (
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="text-[var(--muted)]">Related assets:</span>
                  {pathQ.data.related_assets.map((a) => (
                    <Link
                      key={a.asset_id}
                      to={`/assets/${assetRouteId(a)}`}
                      className="rounded-full bg-white/10 px-2 py-0.5 text-[var(--accent)] hover:underline"
                    >
                      {a.display_name ?? a.graph_node_id}
                    </Link>
                  ))}
                </div>
              ) : null}
              <GraphCanvas
                nodes={pathQ.data.nodes}
                edges={pathQ.data.edges}
                highlightNodeIds={highlightNodes}
                highlightEdgeIds={highlightEdges}
                onNodeClick={onGraphNodeClick}
              />
            </>
          ) : (
            <p className="text-sm text-[var(--muted)]">Select an alert to inspect its attack path graph.</p>
          )}
        </div>
      </div>
    </div>
  );
}
