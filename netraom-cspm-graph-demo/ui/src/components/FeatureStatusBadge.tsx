const STYLES: Record<string, string> = {
  live: "bg-emerald-500/20 text-emerald-300",
  partial: "bg-amber-500/20 text-amber-300",
  planned: "bg-slate-500/20 text-slate-300",
};

export function FeatureStatusBadge({ rollout }: { rollout?: string }) {
  const key = (rollout ?? "live").toLowerCase();
  const label = key === "live" ? "Live" : key === "partial" ? "Partial" : "Planned";
  return (
    <span className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${STYLES[key] ?? STYLES.live}`}>
      {label}
    </span>
  );
}