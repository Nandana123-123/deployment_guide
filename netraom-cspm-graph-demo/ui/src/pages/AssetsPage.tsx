import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { AssetDetailDrawer } from "@/components/assets/AssetDetailDrawer";
import { DataTable, type Column } from "@/components/DataTable";
import { downloadCsv } from "@/lib/csvExport";
import { FilterChip } from "@/components/FilterChip";
import { SortSelect } from "@/components/SortSelect";
import { assetRouteId, getAssetFacets, getAssets, type Asset, type AssetSort } from "@/lib/api";
import { ASSET_CATEGORIES, type AssetCategory } from "@/lib/filters";

const PAGE = 50;

export function AssetsPage() {
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const category = (searchParams.get("category") ?? "all") as AssetCategory;
  const cloud = searchParams.get("cloud") ?? "";
  const exposed = searchParams.get("exposed") ?? "";
  const sort = (searchParams.get("sort") ?? "name") as AssetSort;
  const order = (searchParams.get("order") ?? "asc") as "asc" | "desc";
  const q = searchParams.get("q") ?? "";
  const offset = Number(searchParams.get("offset") ?? "0");

  const facets = useQuery({ queryKey: ["asset-facets"], queryFn: getAssetFacets });

  const query = useQuery({
    queryKey: ["assets", category, cloud, exposed, sort, order, q, offset],
    queryFn: () =>
      getAssets({
        limit: PAGE,
        offset,
        q: q || undefined,
        cloud: cloud || undefined,
        category,
        internet_exposed: exposed === "true" ? true : exposed === "false" ? false : undefined,
        sort,
        order,
      }),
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

  const columns = useMemo<Column<Asset>[]>(
    () => [
      {
        key: "name",
        header: "Name",
        render: (r) => (
          <span className="font-medium text-[var(--accent)]">{r.display_name ?? r.canonical_key}</span>
        ),
      },
      { key: "type", header: "Type", render: (r) => r.resource_type ?? "—" },
      { key: "cloud", header: "Cloud", render: (r) => r.cloud ?? "—" },
      { key: "region", header: "Region", render: (r) => r.region ?? "—" },
      {
        key: "exposed",
        header: "Exposure",
        render: (r) =>
          r.is_internet_exposed ? (
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-300">Internet</span>
          ) : r.is_internet_exposed === false ? (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">Internal</span>
          ) : (
            "—"
          ),
      },
    ],
    [],
  );

  const total = query.data?.total ?? 0;
  const page = Math.floor(offset / PAGE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const catCounts = facets.data?.by_category ?? {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Inventory</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Filter by asset class — VMs, buckets, functions, load balancers, and more.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <SortSelect
            label="Sort"
            value={`${sort}:${order}`}
            options={[
              { value: "name:asc", label: "Name A→Z" },
              { value: "name:desc", label: "Name Z→A" },
              { value: "type:asc", label: "Type A→Z" },
              { value: "region:asc", label: "Region A→Z" },
              { value: "exposed:desc", label: "Exposure (internet first)" },
            ]}
            onChange={(v) => {
              const [s, o] = v.split(":");
              patchParams({ sort: s, order: o });
            }}
          />
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Asset type</div>
        <div className="flex flex-wrap gap-2">
          {ASSET_CATEGORIES.map((c) => (
            <FilterChip
              key={c.id}
              label={c.label}
              count={c.id === "all" ? facets.data?.total : catCounts[c.id]}
              active={category === c.id}
              onClick={() => patchParams({ category: c.id === "all" ? null : c.id })}
            />
          ))}
        </div>
        <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Cloud & exposure</div>
        <div className="flex flex-wrap gap-2">
          <FilterChip label="All clouds" active={!cloud} onClick={() => patchParams({ cloud: null })} />
          <FilterChip
            label="AWS"
            count={facets.data?.by_cloud.aws}
            active={cloud === "aws"}
            onClick={() => patchParams({ cloud: cloud === "aws" ? null : "aws" })}
          />
          <FilterChip
            label="GCP"
            count={facets.data?.by_cloud.gcp}
            active={cloud === "gcp"}
            onClick={() => patchParams({ cloud: cloud === "gcp" ? null : "gcp" })}
          />
          <FilterChip
            label="Internet exposed"
            count={facets.data?.internet_exposed}
            active={exposed === "true"}
            onClick={() => patchParams({ exposed: exposed === "true" ? null : "true" })}
          />
          <FilterChip
            label="Internal only"
            active={exposed === "false"}
            onClick={() => patchParams({ exposed: exposed === "false" ? null : "false" })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          className="min-w-[240px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"
          placeholder="Search name, ARN, resource type…"
          value={q}
          onChange={(e) => patchParams({ q: e.target.value || null })}
        />
        <span className="text-sm text-[var(--muted)]">
          {total} matching {total === 1 ? "asset" : "assets"}
        </span>
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
          disabled={!query.data?.items.length}
          onClick={() =>
            query.data &&
            downloadCsv(
              "assets-export.csv",
              query.data.items.map((a) => ({
                asset_id: a.asset_id,
                name: a.display_name ?? a.canonical_key,
                type: a.resource_type ?? "",
                cloud: a.cloud ?? "",
                region: a.region ?? "",
                exposed: a.is_internet_exposed ?? "",
              })),
            )
          }
        >
          Export CSV (page)
        </button>
      </div>

      {query.isLoading ? <p className="text-sm text-[var(--muted)]">Loading inventory…</p> : null}
      {query.data ? (
        <DataTable
          columns={columns}
          rows={query.data.items}
          onRowClick={(row) => setDrawerId(assetRouteId(row))}
        />
      ) : null}
      {drawerId ? <AssetDetailDrawer assetId={drawerId} onClose={() => setDrawerId(null)} /> : null}

      {total > PAGE ? (
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            className="rounded border border-[var(--border)] px-2 py-1 disabled:opacity-40"
            disabled={offset === 0}
            onClick={() => patchParams({ offset: String(Math.max(0, offset - PAGE)) })}
          >
            Previous
          </button>
          <span className="text-[var(--muted)]">
            Page {page} / {pages}
          </span>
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
  );
}
