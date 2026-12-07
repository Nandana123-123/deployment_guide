import { useEffect, useRef, useState } from "react";

import { clearSession, loadSession, refreshSession } from "../lib/auth";

const IDLE_MS = 50 * 60_000;
const WARN_MS = 45 * 60_000;

/** Warn before Cognito ID token expiry; offer extend session via refresh token. */
export function SessionIdleGuard() {
  const [warn, setWarn] = useState(false);
  const lastActiveRef = useRef(Date.now());

  useEffect(() => {
    if (!loadSession()) return;

    const bump = () => {
      lastActiveRef.current = Date.now();
      setWarn(false);
    };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);

    const tick = window.setInterval(() => {
      const idle = Date.now() - lastActiveRef.current;
      if (idle >= IDLE_MS) {
        clearSession();
        window.location.reload();
        return;
      }
      if (idle >= WARN_MS) setWarn(true);
    }, 30_000);

    return () => {
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
      window.clearInterval(tick);
    };
  }, []);

  if (!warn) return null;

  return (
    <motionDialog className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-amber-500/40 bg-slate-900 p-4 text-sm shadow-xl">
      <p className="font-medium text-amber-200">Session idle</p>
      <p className="mt-1 text-slate-400">You will be signed out soon unless you stay active or extend the session.</p>
      <button
        type="button"
        className="mt-3 rounded-lg bg-sky-600 px-3 py-1.5 text-white hover:bg-sky-500"
        onClick={async () => {
          await refreshSession();
          lastActiveRef.current = Date.now();
          setWarn(false);
        }}
      >
        Extend session
      </button>
    </motionDialog>
  );
}

function motionDialog({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <motionAside className={className}>{children}</motionAside>;
}

function motionAside({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}