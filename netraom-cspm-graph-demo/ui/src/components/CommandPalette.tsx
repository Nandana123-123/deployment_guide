import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const NAV = [
  { label: "Dashboard", path: "/" },
  { label: "Asset Inventory", path: "/assets" },
  { label: "Trust Graph", path: "/trust-graph" },
  { label: "Security Findings", path: "/findings" },
  { label: "Attack Path Analysis", path: "/attack-paths" },
  { label: "Risk Analytics", path: "/risk" },
  { label: "Security Posture", path: "/security" },
  { label: "Audit Logs", path: "/audit" },
  { label: "Settings", path: "/settings" },
  { label: "Learn overview", path: "/learn" },
  { label: "SQL Lab", path: "/learn/postgres" },
  { label: "Graph Lab", path: "/learn/graph" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return NAV;
    return NAV.filter((n) => n.label.toLowerCase().includes(needle));
  }, [q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setOpen(false)}
    >
      <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()} role="presentation">
        <input
          autoFocus
          className="w-full rounded-t-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]"
          placeholder="Jump to page…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <ul className="max-h-64 overflow-auto rounded-b-lg border border-t-0 border-[var(--border)] bg-[var(--card)]">
          {items.map((item) => (
            <li key={item.path}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-white/5"
                onClick={() => {
                  navigate(item.path);
                  setOpen(false);
                  setQ("");
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
          {items.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[var(--muted)]">No matches</li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}