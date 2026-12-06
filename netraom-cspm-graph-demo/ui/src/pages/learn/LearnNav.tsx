import { NavLink } from "react-router-dom";
import clsx from "clsx";

const tabs = [
  { to: "/learn", label: "Overview", end: true },
  { to: "/learn/inventory", label: "Raw → normalized", end: false },
  { to: "/learn/postgres", label: "Postgres lab", end: false },
  { to: "/learn/graph", label: "Graph lab", end: false },
  { to: "/learn/cookbook", label: "Cookbook", end: false },
];

export function LearnNav() {
  return (
    <nav className="mb-6 flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
      {tabs.map(({ to, label, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            clsx(
              "rounded-lg px-3 py-1.5 text-sm",
              isActive ? "bg-[var(--accent)] text-white" : "text-[var(--muted)] hover:bg-white/5",
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
