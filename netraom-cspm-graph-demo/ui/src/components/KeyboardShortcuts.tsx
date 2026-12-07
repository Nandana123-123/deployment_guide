import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export function KeyboardShortcuts() {
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    let seq = "";
    let timer: number | undefined;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key !== "Escape") return;
      }
      if (e.key === "?") {
        setHelp((v) => !v);
        return;
      }
      if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>('input[data-global-search="true"]');
        if (search) {
          e.preventDefault();
          search.focus();
        }
      }
      if (e.key.toLowerCase() === "g") {
        seq = "g";
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          seq = "";
        }, 800);
        return;
      }
      if (seq === "g") {
        if (e.key === "d") navigate("/");
        if (e.key === "f") navigate("/findings");
        if (e.key === "s") navigate("/security");
        if (e.key === "a") navigate("/assets");
        seq = "";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  if (!help) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal>
      <div className="max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-xl">
        <h2 className="text-lg font-semibold">Keyboard shortcuts</h2>
        <ul className="mt-2 space-y-1 text-sm text-[var(--muted)]">
          <li>
            <kbd className="rounded bg-black/20 px-1">Ctrl/Cmd+K</kbd> Command palette
          </li>
          <li>
            <kbd className="rounded bg-black/20 px-1">g</kbd> then <kbd className="rounded bg-black/20 px-1">d</kbd>{" "}
            Dashboard
          </li>
          <li>
            <kbd className="rounded bg-black/20 px-1">g</kbd> then <kbd className="rounded bg-black/1">f</kbd>{" "}
            Findings
          </li>
          <li>
            <kbd className="rounded bg-black/20 px-1">?</kbd> Toggle this help
          </li>
        </ul>
        <button type="button" className="mt-3 text-sm text-[var(--accent)]" onClick={() => setHelp(false)}>
          Close
        </button>
      </div>
    </div>
  );
}