import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type Toast = {
  id: string;
  message: string;
  undo?: () => void;
};

const ToastContext = createContext<{
  toasts: Toast[];
  push: (message: string, undo?: () => void) => void;
  dismiss: (id: string) => void;
} | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const push = useCallback(
    (message: string, undo?: () => void) => {
      const id = crypto.randomUUID();
      setToasts((t) => [...t.slice(-4), { id, message, undo }]);
      window.setTimeout(() => dismiss(id), undo ? 8000 : 4000);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toasts, push, dismiss }), [toasts, push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm shadow-lg"
          >
            <p>{t.message}</p>
            {t.undo ? (
              <button
                type="button"
                className="mt-1 text-xs text-[var(--accent)] underline"
                onClick={() => {
                  t.undo?.();
                  dismiss(t.id);
                }}
              >
                Undo
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast requires ToastProvider");
  return ctx;
}