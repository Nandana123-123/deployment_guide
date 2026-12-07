import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/AppShell";
import { ExplainProvider } from "@/lib/explainMode";
import { ThemeProvider } from "@/lib/theme";
import { ToastProvider } from "@/lib/toast";
import { AssetDetailPage } from "@/pages/AssetDetailPage";
import { AssetsPage } from "@/pages/AssetsPage";
import { AttackPathPage } from "@/pages/AttackPathPage";
import { AuditLogsPage } from "@/pages/AuditLogsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { FindingsPage } from "@/pages/FindingsPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { RiskAnalyticsPage } from "@/pages/RiskAnalyticsPage";
import { SecurityDashboardPage } from "@/pages/SecurityDashboardPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TrustGraphPage } from "@/pages/TrustGraphPage";
import { CookbookPage } from "@/pages/learn/CookbookPage";
import { GraphLabPage } from "@/pages/learn/GraphLabPage";
import { OverviewPage } from "@/pages/learn/OverviewPage";
import { InventoryPipelinePage } from "@/pages/learn/InventoryPipelinePage";
import { PostgresLabPage } from "@/pages/learn/PostgresLabPage";

const qc = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <ExplainProvider>
          <ToastProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<AppShell />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="assets" element={<AssetsPage />} />
                  <Route path="assets/:assetId" element={<AssetDetailPage />} />
                  <Route path="trust-graph" element={<TrustGraphPage />} />
                  <Route path="findings" element={<FindingsPage />} />
                  <Route path="attack-paths" element={<AttackPathPage />} />
                  <Route path="risk" element={<RiskAnalyticsPage />} />
                  <Route path="security" element={<SecurityDashboardPage />} />
                  <Route path="learn" element={<OverviewPage />} />
                  <Route path="learn/inventory" element={<InventoryPipelinePage />} />
                  <Route path="learn/postgres" element={<PostgresLabPage />} />
                  <Route path="learn/graph" element={<GraphLabPage />} />
                  <Route path="learn/cookbook" element={<CookbookPage />} />
                  <Route path="audit" element={<AuditLogsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="analytics" element={<Navigate to="/risk" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </ToastProvider>
        </ExplainProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}