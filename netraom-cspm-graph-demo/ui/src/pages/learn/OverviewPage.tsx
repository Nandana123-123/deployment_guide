import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { getLearnStats } from "@/lib/api";
import { LearnNav } from "@/pages/learn/LearnNav";

const ADMINER = "http://localhost:8081/?pgsql=postgres&username=student&db=cspm_demo";
const NEO4J = "http://localhost:7474";

export function OverviewPage() {
  const stats = useQuery({ queryKey: ["learn-stats"], queryFn: getLearnStats });

  const pg = stats.data?.postgres;
  const neo = stats.data?.neo4j;

  return (
    <div className="space-y-6">
      <LearnNav />
      <h1 className="text-2xl font-semibold">Learn — two stores, one story</h1>
      <p className="max-w-3xl text-[var(--muted)]">
        Netraom keeps <strong className="text-[var(--foreground)]">portal facts</strong> in Postgres (inventory rows,
        finding fingerprints, filters) and <strong className="text-[var(--foreground)]">trust paths</strong> in a graph
        (Neo4j here; Neptune in production). Misconfigs are mostly one SQL row per asset; toxic combinations add{" "}
        <code className="text-xs">trust_graph_node_ids</code> and <code className="text-xs">path_edges</code> from a
        graph walk.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[var(--border)] p-4">
          <h2 className="mb-2 font-medium">Postgres (RDBMS)</h2>
          <ul className="space-y-1 text-sm text-[var(--muted)]">
            <li>Tables: <code>assets</code>, <code>findings</code></li>
            <li>Inventory / Findings UI → SELECT + facets</li>
            <li>
              Adminer:{" "}
              <a className="text-[var(--accent)] underline" href={ADMINER} target="_blank" rel="noreferrer">
                {ADMINER}
              </a>{" "}
              (password <code>student</code>; if login fails, clear cookies for localhost:8081 and retry)
            </li>
          </ul>
          {pg && (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-[var(--muted)]">Assets</dt>
              <dd>{pg.assets}</dd>
              <dt className="text-[var(--muted)]">Findings</dt>
              <dd>{pg.findings}</dd>
              <dt className="text-[var(--muted)]">CSPM</dt>
              <dd>{pg.findings_cspm}</dd>
              <dt className="text-[var(--muted)]">Toxic combos</dt>
              <dd>{pg.findings_toxic_combo}</dd>
            </dl>
          )}
        </section>

        <section className="rounded-xl border border-[var(--border)] p-4">
          <h2 className="mb-2 font-medium">Neo4j (graph)</h2>
          <ul className="space-y-1 text-sm text-[var(--muted)]">
            <li>Labels: <code>TrustGraphNode</code>, rel <code>TRUST_EDGE</code></li>
            <li>Asset graph / combo paths → neighborhood + Cypher</li>
            <li>
              Browser:{" "}
              <a className="text-[var(--accent)] underline" href={NEO4J} target="_blank" rel="noreferrer">
                {NEO4J}
              </a>{" "}
              (neo4j / changeme)
            </li>
          </ul>
          {neo && (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-[var(--muted)]">Nodes</dt>
              <dd>{neo.node_count}</dd>
              <dt className="text-[var(--muted)]">Edges</dt>
              <dd>{neo.edge_count}</dd>
            </dl>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-[var(--border)] p-4 text-sm">
        <h2 className="mb-3 font-medium">Load path (after Dashboard → Load enterprise)</h2>
        <ol className="list-decimal space-y-2 pl-5 text-[var(--muted)]">
          <li>Normalized JSON → API upserts Neo4j nodes/edges and Postgres asset rows.</li>
          <li>Misconfig engine writes CSPM rows to <code>findings</code>.</li>
          <li>Combo engine runs graph patterns → toxic-combo rows with path metadata.</li>
          <li>Portal UI reads Postgres for lists; Neo4j for paths when you open a finding or asset graph.</li>
        </ol>
        <p className="mt-3 text-sm">
          <Link className="text-[var(--accent)] underline" to="/learn/inventory">
            Raw → normalized
          </Link>{" "}
          shows collector JSON vs trust graph bundle before load.
        </p>
        {!pg?.assets && (
          <p className="mt-3 text-amber-400/90">
            No data yet — go to Dashboard and load enterprise or a small lab first.
          </p>
        )}
      </section>
    </div>
  );
}
