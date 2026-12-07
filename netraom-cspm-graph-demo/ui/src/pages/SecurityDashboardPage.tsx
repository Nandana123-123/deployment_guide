import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Term } from "@/components/Term";
import { AreaBreakdownPanel } from "@/components/security/AreaBreakdownPanel";
import { ControlHeartbeat } from "@/components/security/ControlHeartbeat";
import { IdentityBlastRadius } from "@/components/security/IdentityBlastRadius";
import { PostureScoreRing } from "@/components/security/PostureScoreRing";
import { PostureTimeMachine } from "@/components/security/PostureTimeMachine";
import { RecentSecurityActivity } from "@/components/security/RecentSecurityActivity";
import { SecurityControlsPanel } from "@/components/security/SecurityControlsPanel";
import { WhatIfPanel } from "@/components/security/WhatIfPanel";
import {
  getFixturesManifest,
  getSecurityOverview,
  type AreaScore,
  type SimulateResult,
} from "@/lib/api";

export function SecurityDashboardPage() {
  const [simulation, setSimulation] = useState<SimulateResult | null>(null);

  const fixtures = useQuery({
    queryKey: ["fixtures"],
    queryFn: () => getFixturesManifest(),
    retry: 1,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  const activeFixture =
    fixtures.data?.active_fixture ?? fixtures.data?.default_fixture ?? "aws";

  const overview = useQuery({
    queryKey: ["security-overview", "7d", activeFixture],
    queryFn: () => getSecurityOverview("7d", activeFixture),
    retry: 1,
    enabled: fixtures.isSuccess || fixtures.isError,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  const posture = overview.data?.posture;
  const baseScore = posture?.score ?? 0;
  const displayScore = simulation?.projected_score ?? baseScore;
  const displayGrade = simulation?.grade ?? posture?.grade ?? "F";
  const fixCount = simulation?.applied_fixes?.length ?? 0;

  const areas: AreaScore[] = useMemo(() => {
    if (simulation?.areas?.length) return simulation.areas;
    if (posture?.area_scores?.length) return posture.area_scores;
    return [];
  }, [simulation, posture]);

  const ringPosture = useMemo(() => {
    if (!posture) return null;
    return { ...posture, score: displayScore, grade: displayGrade };
  }, [posture, displayScore, displayGrade]);

  const loading = overview.isLoading;
  const errored = overview.isError;
  const isAdmin = overview.data?.role === "admin";

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            <Term term="Posture score">Security posture</Term>
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Synthetic demo data — numbers follow the active dataset ({overview.data?.active_fixture ?? activeFixture}
            ).
          </p>
        </div>
        <button
          type="button"
          title="Preview only, not connected yet"
          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)]"
          onClick={() => window.alert("Export report — preview only, not connected yet.")}
        >
          Export report
        </button>
      </header>

      {loading ? (
        <p className="text-sm text-[var(--muted)]">Loading security data…</p>
      ) : errored ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          Could not load security overview (
          {overview.error instanceof Error ? overview.error.message : "error"}).
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="space-y-4">
              <section
                id="posture-score"
                className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
              >
                <h2 className="mb-1 text-sm font-medium text-[var(--muted)]">Posture score</h2>
                <p className="mb-3 text-xs text-[var(--muted)]">Updates with What-if below</p>
                {ringPosture ? (
                  <>
                    <PostureScoreRing posture={ringPosture} />
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      {fixCount > 0
                        ? `Projected after ${fixCount} fix(es)`
                        : "Current posture from live findings"}
                    </p>
                  </>
                ) : null}
              </section>

              {areas.length > 0 ? (
                <AreaBreakdownPanel
                  areas={areas}
                  note="Bars grow when you apply a fix in the What-if panel."
                />
              ) : null}

              <WhatIfPanel
                fixture={activeFixture}
                baseScore={baseScore}
                onResult={setSimulation}
              />

              <PostureTimeMachine fixture={activeFixture} currentScore={baseScore} />
            </div>

            <div className="space-y-4">
              <SecurityControlsPanel />
              <ControlHeartbeat />
              <IdentityBlastRadius />
            </div>
          </div>

          <RecentSecurityActivity isAdmin={isAdmin} />
        </>
      )}
    </div>
  );
}