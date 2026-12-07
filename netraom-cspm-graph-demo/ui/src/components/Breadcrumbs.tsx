import { Link, useLocation } from "react-router-dom";

const LABELS: Record<string, string> = {
  assets: "Inventory",
  findings: "Findings",
  security: "Security Posture",
  "trust-graph": "Trust Graph",
  "attack-paths": "Attack Paths",
  risk: "Risk Analytics",
  audit: "Audit Logs",
  settings: "Settings",
  profile: "Profile",
  learn: "Learn",
  inventory: "Inventory pipeline",
  postgres: "SQL lab",
  graph: "Graph lab",
  cookbook: "Cookbook",
};

export function Breadcrumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  let acc = "";
  const crumbs = parts.map((part, i) => {
    acc += `/${part}`;
    const label = LABELS[part] ?? (part.length > 20 ? `${part.slice(0, 8)}…` : part);
    const last = i === parts.length - 1;
    return { href: acc, label, last };
  });

  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-xs text-[var(--muted)]">
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link to="/" className="hover:text-[var(--foreground)]">
            Dashboard
          </Link>
        </li>
        {crumbs.map((c) => (
          <li key={c.href} className="flex items-center gap-1">
            <span aria-hidden>›</span>
            {c.last ? (
              <span className="text-[var(--foreground)]">{c.label}</span>
            ) : (
              <Link to={c.href} className="hover:text-[var(--foreground)]">
                {c.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}