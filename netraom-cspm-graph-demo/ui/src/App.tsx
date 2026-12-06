import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/AppShell";
import { AssetDetailPage } from "@/pages/AssetDetailPage";
import { AssetsPage } from "@/pages/AssetsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { FindingsPage } from "@/pages/FindingsPage";
import { CookbookPage } from "@/pages/learn/CookbookPage";
import { GraphLabPage } from "@/pages/learn/GraphLabPage";
import { OverviewPage } from "@/pages/learn/OverviewPage";
import { InventoryPipelinePage } from "@/pages/learn/InventoryPipelinePage";
import { PostgresLabPage } from "@/pages/learn/PostgresLabPage";

const qc = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="assets" element={<AssetsPage />} />
            <Route path="assets/:assetId" element={<AssetDetailPage />} />
            <Route path="findings" element={<FindingsPage />} />
            <Route path="learn" element={<OverviewPage />} />
            <Route path="learn/inventory" element={<InventoryPipelinePage />} />
            <Route path="learn/postgres" element={<PostgresLabPage />} />
            <Route path="learn/graph" element={<GraphLabPage />} />
            <Route path="learn/cookbook" element={<CookbookPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
