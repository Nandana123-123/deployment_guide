import {
  LayoutDashboard,
  Database,
  GitBranch,
  ShieldAlert,
  Route,
  BarChart3,
  Shield,
  GraduationCap,
  DatabaseZap,
  Network,
  ScrollText,
  Settings,
  User,
  Moon,
  Sun,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import clsx from "clsx";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CommandPalette } from "@/components/CommandPalette";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { PresenterMode } from "@/components/PresenterMode";
import { useMe } from "@/hooks/useMe";
import { useExplainMode } from "@/lib/explainMode";
import { useTheme } from "@/lib/theme";

type NavItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  adminOnly?: boolean;
};

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operations",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/assets", label: "Asset Inventory", icon: Database },
      { to: "/trust-graph", label: "Trust Graph", icon: Network },
      { to: "/findings", label: "Security Findings", icon: ShieldAlert },
      { to: "/attack-paths", label: "Attack Path Analysis", icon: Route },
      { to: "/risk", label: "Risk Analytics", icon: BarChart3 },
      { to: "/security", label: "Security Posture", icon: Shield },
    ],
  },
  {
    title: "Learn",
    items: [
      { to: "/learn", label: "Learn", icon: GraduationCap, end: true },
      { to: "/learn/postgres", label: "SQL Lab", icon: DatabaseZap },
      { to: "/learn/graph", label: "Graph Lab", icon: GitBranch },
    ],
  },
  {
    title: "Administration",
    items: [
      { to: "/audit", label: "Audit Logs", icon: ScrollText },
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/profile", label: "User Profile", icon: User },
    ],
  },
];

export function AppShell() {
  const { resolved, setTheme } = useTheme();
  const { on: explainOn, setOn: setExplainOn } = useExplainMode();
  const me = useMe();

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <CommandPalette />
      <KeyboardShortcuts />
      <PresenterMode />
      <aside className="border-b border-[var(--border)] bg-[var(--card)]/95 p-4 lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="mb-4 flex items-center gap-2 lg:mb-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">CSPM Trust Graph</div>
            <div className="text-[10px] uppercase tracking-wide text-[var(--muted)]">Enterprise demo</div>
          </div>
        </div>
        <nav className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto lg:max-h-none">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {section.title}
              </div>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  if (item.adminOnly && me.data?.role !== "admin") return null;
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          clsx(
                            "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition",
                            isActive
                              ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/30"
                              : "text-[var(--muted)] hover:bg-white/5 hover:text-[var(--foreground)]",
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col p-4 lg:p-8">
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
          {me.data?.username ? (
            <span className="mr-auto text-xs text-[var(--muted)]">
              {me.data.username} · <span className="capitalize">{me.data.role}</span>
            </span>
          ) : null}
          <button
            type="button"
            className={
              explainOn
                ? "rounded-lg bg-cyan-600 px-2 py-1 text-xs text-slate-900"
                : "rounded-lg border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted)]"
            }
            onClick={() => setExplainOn(!explainOn)}
          >
            Explain terms
          </button>
          <button
            type="button"
            className="flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted)] hover:border-cyan-500/40"
            onClick={() => setTheme(resolved === "dark" ? "light" : "dark")}
            aria-label="Toggle color theme"
          >
            {resolved === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            Theme
          </button>
        </div>
        <div className="flex-1">
          <Breadcrumbs />
          <Outlet />
        </div>
        <footer className="mt-8 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
          Synthetic lab data only · API-backed metrics · Cognito JWT on cloud deploy
        </footer>
      </main>
    </div>
  );
}