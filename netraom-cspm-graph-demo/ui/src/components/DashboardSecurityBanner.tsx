import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Shield } from "lucide-react";

import { getFixturesManifest, getSecurityOverview } from "@/lib/api";

export function DashboardSecurityBanner() {
  const fixtures = useQuery({
    queryKey: ["fixtures"],
    queryFn: () => getFixturesManifest(),
    retry: 1,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  const activeFixture =
    fixtures.data?.active_fixture ?? fixtures.data?.default_fixture ?? "aws";

  const q = useQuery({
    queryKey: ["security-overview", "7d", activeFixture],
    queryFn: () => getSecurityOverview("7d", activeFixture),
    retry: 1,
    enabled: fixtures.isSuccess || fixtures.isError,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  const posture = q.data?.posture;
  const controls = q.data?.controls_summary;
  const blocked = q.data?.aggregates?.blocked_requests;

  if (q.isError || !posture) {
    return null;
  }

  return (
    <Link
      to="/security"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm transition hover:bg-sky-500/15"
    >
      <div className="flex items-center gap-2">
        <Shield className="h-5 w-5 text-sky-400" />
        <span>
          Security posture <strong className="text-sky-200">{posture.score}/100 (grade {posture.grade})</strong>
        </span>
      </div>
      <div className="flex flex-wrap gap-4 text-[var(--muted)]">
        {controls ? (
          <span>
            {controls.active}/{controls.total} controls active
          </span>
        ) : null}
        {blocked != null ? <span>{blocked} blocked requests (7d)</span> : null}
        <span className="text-sky-400">Open security dashboard →</span>
      </div>
    </Link>
  );
}