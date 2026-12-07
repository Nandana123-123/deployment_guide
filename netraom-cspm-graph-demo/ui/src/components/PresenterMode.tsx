import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import steps from "@/data/presenterSteps.json";

export function PresenterMode() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const on = params.get("presenter") === "1";
  const step = Number(params.get("step") ?? "0");

  const list = useMemo(() => steps as { title: string; route: string; highlight: string; script: string }[], []);

  if (!on) return null;

  const current = list[Math.min(step, list.length - 1)];

  const go = (idx: number) => {
    const next = list[idx];
    setParams({ presenter: "1", step: String(idx) });
    navigate(next.route);
    if (next.highlight) {
      window.setTimeout(() => {
        document.getElementById(next.highlight)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 300);
    }
  };

  return (
    <aside className="fixed bottom-4 left-4 z-40 max-w-sm rounded-xl border border-violet-500/40 bg-[var(--card)] p-4 shadow-xl">
      <h2 className="text-sm font-semibold text-violet-300">Presenter mode</h2>
      <p className="mt-2 text-sm">{current.script}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">
        Step {step + 1}/{list.length}: {current.title}
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="rounded border border-[var(--border)] px-2 py-1 text-xs disabled:opacity-40"
          disabled={step <= 0}
          onClick={() => go(step - 1)}
        >
          Back
        </button>
        <button
          type="button"
          className="rounded bg-violet-600 px-2 py-1 text-xs text-white disabled:opacity-40"
          disabled={step >= list.length - 1}
          onClick={() => go(step + 1)}
        >
          Next
        </button>
      </div>
    </aside>
  );
}