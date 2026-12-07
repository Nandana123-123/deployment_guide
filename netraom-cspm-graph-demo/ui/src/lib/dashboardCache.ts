import type { QueryClient } from "@tanstack/react-query";

import type { LoadResult, Paginated } from "@/lib/api";

/** Query keys used by the dashboard stat cards (keep in sync with DashboardPage). */
export const DASHBOARD_ASSETS_KEY = ["assets", "summary"] as const;
export const DASHBOARD_CSPM_KEY = ["findings", "summary", "cspm"] as const;
export const DASHBOARD_COMBO_KEY = ["findings", "summary", "toxic-combo"] as const;

function summaryPage<T>(total: number): Paginated<T> {
  return { items: [], total, limit: 1, offset: 0 };
}

/** Apply load/switch response to the cache so stat cards update without a full page refresh. */
export function applyLoadResultToDashboardCache(qc: QueryClient, data: LoadResult): void {
  qc.setQueryData(DASHBOARD_ASSETS_KEY, summaryPage(data.assets));
  qc.setQueryData(DASHBOARD_CSPM_KEY, summaryPage(data.misconfig_findings));
  qc.setQueryData(DASHBOARD_COMBO_KEY, summaryPage(data.combo_findings));
}

export async function refreshDashboardQueries(qc: QueryClient): Promise<void> {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ["fixtures"] }),
    qc.invalidateQueries({ queryKey: ["assets"] }),
    qc.invalidateQueries({ queryKey: ["findings"] }),
    qc.invalidateQueries({ queryKey: ["asset-facets"] }),
    qc.invalidateQueries({ queryKey: ["finding-facets"] }),
    qc.invalidateQueries({ queryKey: ["learn-stats"] }),
    qc.invalidateQueries({ queryKey: ["finding-facets-security"] }),
    qc.invalidateQueries({ queryKey: ["security-overview"] }),
    qc.invalidateQueries({ queryKey: ["hood"] }),
    qc.invalidateQueries({ queryKey: ["finding-path"] }),
  ]);
}