import { FormEvent, useEffect, useState } from "react";

import {
  clearSession,
  ensureCsrf,
  loadSession,
  loginLockoutMessage,
  signIn,
  signOutEverywhere,
} from "../lib/auth";
import { SessionIdleGuard } from "./SessionIdleGuard";

type Props = {
  children: React.ReactNode;
};

export function LoginGate({ children }: Props) {
  const [user, setUser] = useState(loadSession()?.username ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState(() => loadSession());
  const [role, setRole] = useState<string>("…");

  useEffect(() => {
    if (!session) {
      setRole("…");
      return;
    }
    const token = loadSession()?.idToken;
    let cancelled = false;
    (async () => {
      try {
        await ensureCsrf();
        const res = await fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401 || res.status === 403) throw new Error("expired");
        if (!res.ok) return;
        const data = (await res.json()) as { role?: string };
        if (!cancelled) setRole(data.role ?? "viewer");
      } catch {
        if (!cancelled) {
          setSession(null);
          clearSession();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const lockMsg = loginLockoutMessage();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (lockMsg) {
      setError(lockMsg);
      return;
    }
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
      <div className="min-h-screen bg-[var(--background,#0f172a)] text-[var(--foreground,#e2e8f0)]">
        <header className="border-b border-slate-800 bg-slate-950/90 px-4 py-2 text-xs backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400">
              Signed in as <strong className="text-slate-100">{session.username}</strong>
              <span id="role-badge" className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                role: {role}
              </span>
              <span className="ml-2 text-slate-500">(fixture snapshots, not a live account scan)</span>
            </span>
            <button
              type="button"
              className="rounded px-2 py-1 text-sky-400 hover:bg-slate-800 hover:underline"
              onClick={() => {
                void signOutEverywhere();
                setSession(null);
              }}
            >
              Sign out
            </button>
          </div>
        </header>
        <SessionIdleGuard />
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-950 to-slate-900 p-6 text-slate-100">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl backdrop-blur"
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">CSPM Trust Graph</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with your sandbox Cognito account. Inventory, findings, graphs, and APIs stay blocked
            until authentication succeeds.
          </p>
        </div>
        <label className="block text-sm">
          <span className="text-slate-300">Email / username</span>
          <input
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none ring-sky-500/40 focus:ring-2"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="text-slate-300">Password</span>
          <input
            type="password"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none ring-sky-500/40 focus:ring-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            minLength={12}
          />
        </label>
        {lockMsg ? <p className="text-sm text-amber-400">{lockMsg}</p> : null}
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button
          type="submit"
          disabled={busy || Boolean(lockMsg)}
          className="w-full rounded-lg bg-sky-600 py-2.5 font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in securely"}
        </button>
        <p className="text-center text-xs text-slate-500">
          Optional MFA can be enabled on your Cognito user. Sessions expire automatically; tokens refresh in
          the background when active.
        </p>
      </form>
    </div>
  );
}