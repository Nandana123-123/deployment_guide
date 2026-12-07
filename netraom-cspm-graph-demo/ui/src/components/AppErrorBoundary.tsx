import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("App render error", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 p-6 text-slate-100">
          <div className="mx-auto max-w-lg rounded-xl border border-red-500/40 bg-slate-900 p-6">
            <h1 className="text-lg font-semibold text-red-300">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-400">
              The dashboard failed to load. Try signing out and back in, or hard-refresh the page (Ctrl+Shift+R).
            </p>
            <pre className="mt-4 max-h-48 overflow-auto rounded-lg bg-black/40 p-3 text-xs text-red-200">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-sm text-white"
              onClick={() => {
                sessionStorage.clear();
                window.location.reload();
              }}
            >
              Sign out and reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}