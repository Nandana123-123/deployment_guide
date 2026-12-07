import { useState } from "react";

import { stepUpSignIn } from "@/lib/auth";

export function StepUpDialog({
  open,
  title,
  onClose,
  onSuccess,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await stepUpSignIn(password);
      setPassword("");
      onSuccess();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Re-authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Enter your password again. This refreshes your sign-in for sensitive admin actions.
        </p>
        <input
          type="password"
          autoComplete="current-password"
          className="mt-3 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? <p className="mt-2 text-sm text-red-400">{error}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !password}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm text-white disabled:opacity-50"
            onClick={() => void submit()}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}