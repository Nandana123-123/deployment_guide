import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { getFindings, getFixturesManifest } from "@/lib/api";

type Snapshot = {
  fixture: string;
  total: number;
  critical: number;
  high: number;
  ts: number;
};

const STORAGE_KEY = "cspm_last_visit_snapshot";

function readSnapshot(): Snapshot | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export function WhatChangedCard() {
  const fixtures = useQuery({ queryKey: ["fixtures"], queryFn: getFixturesManifest });
  const active = fixtures.data?.active_fixture ?? "aws";

  const findings = useQuery({
    queryKey: ["what-changed", active],
    queryFn: () => getFindings({ limit: 500, offset: 0 }),
    enabled: fixtures.isSuccess || fixtures.isError,
  });

  const current = useMemo(() => {
    const items = findings.data?.items ?? [];
    const critical = items.filter((f) => f.severity === "critical").length;
    const high = items.filter((f) => f.severity === "high").length;
    return {
      fixture: active,
      total: findings.data?.total ?? items.length,
      critical,
      high,
      ts: Date.now(),
    };
  }, [findings.data, active]);

  useEffect(() => {
    if (!findings.isSuccess) return;
    const prev = readSnapshot();
    if (!prev || prev.fixture !== current.fixture) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    }
  }, [findings.isSuccess, current]);

  const prev = readSnapshot();
  const sameFixture = prev?.fixture === current.fixture;
  const deltaTotal = sameFixture && prev ? current.total - prev.total : 0;
  const deltaCritical = sameFixture && prev ? current.critical - prev.critical : 0;

  useEffect(() => {
    const onUnload = () => {
      if (findings.isSuccess) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [findings.isSuccess, current]);

  if (findings.isLoading) {
    return (
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 animate-pulse">
        <div className="h-4 w-48 rounded bg-white/10" />
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <h2 className="text-sm font-medium text-[var(--muted)]">What changed since your last visit</h2>
      <p className="mt-2 text-sm">
        Dataset <strong>{active}</strong> · {current.total} open findings
        {sameFixture && prev ? (
          <>
            {" "}
            ({deltaTotal >= 0 ? "+" : ""}
            {deltaTotal} total
            {deltaCritical !== 0 ? `, ${deltaCritical >= 0 ? "+" : ""}${deltaCritical} critical` : ""})
          </>
        ) : (
          <span className="text-[var(--muted)]"> — first visit for this dataset</span>
        )}
      </p>
    </section>
  );
}