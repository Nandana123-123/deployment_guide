import { Link } from "react-router-dom";

import { useExplainMode } from "@/lib/explainMode";
import { useTheme } from "@/lib/theme";

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { on, setOn } = useExplainMode();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <h2 className="font-medium">Appearance</h2>
        <label className="mt-3 flex items-center justify-between text-sm">
          Theme
          <select
            className="rounded-lg border border-[var(--border)] bg-transparent px-2 py-1"
            value={theme}
            onChange={(e) => setTheme(e.target.value as "dark" | "light" | "system")}
          >
            <option value="system">System</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className="mt-3 flex items-center justify-between text-sm">
          Explain security terms
          <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        </label>
      </section>
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm">
        <h2 className="font-medium">Dataset</h2>
        <p className="mt-2 text-[var(--muted)]">
          AWS lab and enterprise datasets are switched on the Dashboard (admin only on cloud). Analytics always reflect
          the active snapshot.
        </p>
        <Link to="/" className="mt-2 inline-block text-[var(--accent)]">
          Go to Dashboard →
        </Link>
      </section>
      <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm">
        <h2 className="font-medium">Security posture</h2>
        <Link to="/security" className="mt-2 inline-block text-[var(--accent)]">
          Open security posture page →
        </Link>
      </section>
    </div>
  );
}