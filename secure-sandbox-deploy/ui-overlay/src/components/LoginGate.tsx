import { FormEvent, useState } from "react";

import { clearSession, loadSession, signIn } from "../lib/auth";

type Props = {
  children: React.ReactNode;
};

export function LoginGate({ children }: Props) {
  const [user, setUser] = useState(loadSession()?.username ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState(loadSession);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(user.trim(), password);
      setSession(loadSession());
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <div>
        <div className="border-b border-slate-800 bg-slate-950/80 px-4 py-2 text-xs text-slate-400 flex justify-between">
          <span>
            Signed in as <strong className="text-slate-200">{session.username}</strong> (synthetic sandbox data)
            <span id="role-badge" className="ml-2 text-slate-500"></span>
          </span>
          <button
            type="button"
            className="text-sky-400 hover:underline"
            onClick={() => {
              clearSession();
              setSession(null);
            }}
          >
            Sign out
          </button>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <h1 className="text-lg font-semibold">CSPM sandbox sign-in</h1>
        <p className="text-sm text-slate-400">API data is blocked without authentication.</p>
        <label className="block text-sm">
          Username
          <input
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="block text-sm">
          Password
          <input
            type="password"
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-sky-600 py-2 font-medium hover:bg-sky-500 disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}