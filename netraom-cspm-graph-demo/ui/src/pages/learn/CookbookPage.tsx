import { LearnNav } from "@/pages/learn/LearnNav";

export function CookbookPage() {
  return (
    <div className="space-y-6">
      <LearnNav />
      <h1 className="text-2xl font-semibold">Query cookbook</h1>
      <p className="text-sm text-[var(--muted)]">
        Start with <code>docs/student-guide.md</code> in the repo (full walkthrough + after-demo). Labs below:
      </p>
      <ul className="list-disc space-y-2 pl-5 text-sm">
        <li>
          <code>docs/teaching-sql.md</code> — inventory slices, CSPM findings, toxic-combo bridge columns
        </li>
        <li>
          <code>docs/teaching-cypher.md</code> — public resources, SSH ingress, T2-shaped paths, API Gateway
        </li>
        <li>
          <code>docs/teaching-session-runbook.md</code> — full session agenda and demo script
        </li>
        <li>
          <code>fixtures/raw/*.json</code> — synthetic collector bundles; normalized in <code>fixtures/normalized/</code>
        </li>
      </ul>

      <section className="rounded-xl border border-[var(--border)] p-4">
        <h2 className="mb-2 font-medium">Bridge query (Postgres → Neo4j)</h2>
        <p className="mb-3 text-sm text-[var(--muted)]">
          Pick a toxic-combo row in SQL, copy a node id from <code>trust_graph_node_ids</code>, then in Neo4j:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-[var(--card)] p-3 text-xs">{`MATCH (n:TrustGraphNode { tenant_id: '11111111-1111-4111-8111-111111111111', node_id: '<paste>' })
RETURN n
MATCH (n)-[r:TRUST_EDGE]-(m)
RETURN n, r, m LIMIT 50`}</pre>
      </section>
    </div>
  );
}
