import clsx from "clsx";

export function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-[var(--accent)] bg-[var(--accent)]/20 text-white"
          : "border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:border-white/20 hover:text-[var(--foreground)]",
      )}
    >
      {label}
      {count != null ? <span className="ml-1 opacity-70">({count})</span> : null}
    </button>
  );
}
