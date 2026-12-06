import { useEffect } from "react";

export function JsonPanelModal({
  open,
  onClose,
  title,
  sections,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sections: { id: string; label: string; data: unknown; note?: string }[];
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="text-sm text-[var(--muted)] hover:text-white" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">
          {sections.map((s) => (
            <div key={s.id}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{s.label}</h3>
                <button
                  type="button"
                  className="text-xs text-[var(--accent)] hover:underline"
                  onClick={() => navigator.clipboard.writeText(JSON.stringify(s.data, null, 2))}
                >
                  Copy
                </button>
              </div>
              {s.note && <p className="mb-2 text-xs text-[var(--muted)]">{s.note}</p>}
              <pre className="max-h-64 overflow-auto rounded-lg bg-black/40 p-3 text-[11px] leading-relaxed">
                {JSON.stringify(s.data, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
