import { useQuery } from "@tanstack/react-query";

import { getSecurityControlHealth } from "@/lib/api";

const STATUS_COLOR: Record<string, string> = {
  pass: "text-emerald-400",
  warn: "text-amber-400",
  fail: "text-red-400",
};

export function ControlHealthPanel() {
  const q = useQuery({
    queryKey: ["security-control-health"],
    queryFn: getSecurityControlHealth,
    retry: 1,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });

  if (q.isLoading) {
    return <p className="text-sm text-[var(--muted)]">Running control checks…</p>;
  }
  if (q.isError) {
    return <p className="text-sm text-red-300">Control health unavailable on this API build.</p>;
  }

  const data = q.data!;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Overall{" "}
        <strong className={STATUS_COLOR[data.status] ?? ""}>
          {data.status === "pass" ? "Passing" : "Attention needed"}
        </strong>{" "}
        · {data.passing} passed
        {data.failing ? ` · ${data.failing} failed` : null}
      </p>
      <ul className="space-y-1 text-xs text-[var(--muted)]">
        {data.checks.map((c) => (
          <li key={c.id} className="flex justify-between gap-2">
            <span>{c.name}</span>
            <span className={STATUS_COLOR[c.status]}>{c.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}