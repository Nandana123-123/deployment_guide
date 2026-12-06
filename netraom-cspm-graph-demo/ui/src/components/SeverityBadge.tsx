import clsx from "clsx";

const styles: Record<string, string> = {
  critical: "bg-red-500/20 text-red-300",
  high: "bg-orange-500/20 text-orange-300",
  medium: "bg-yellow-500/20 text-yellow-200",
  low: "bg-slate-500/20 text-slate-300",
};

export function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span
      className={clsx(
        "rounded-full px-2 py-0.5 text-xs capitalize",
        styles[severity] ?? styles.low,
      )}
    >
      {severity}
    </span>
  );
}
