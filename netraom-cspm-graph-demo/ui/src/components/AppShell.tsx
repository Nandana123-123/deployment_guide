import { LayoutDashboard, Database, ShieldAlert, GraduationCap } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import clsx from "clsx";

const links = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/assets", label: "Inventory", icon: Database },
  { to: "/findings", label: "Findings", icon: ShieldAlert },
  { to: "/learn", label: "Learn", icon: GraduationCap },
];

export function AppShell() {
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 border-r border-[var(--border)] bg-[var(--card)] p-4">
        <div className="mb-8 text-lg font-semibold">Trust Graph Demo</div>
        <nav className="flex flex-col gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                  isActive ? "bg-[var(--accent)] text-white" : "text-[var(--muted)] hover:bg-white/5",
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="flex-1 p-8">
        <Outlet />
      </main>
    </div>
  );
}
