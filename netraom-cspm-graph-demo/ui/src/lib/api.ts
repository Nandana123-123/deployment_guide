const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json() as Promise<T>;
}

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export type Paginated<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
};

export type NormalizedAssetPreview = {
  schema_version?: string;
  kind?: string;
  node_id?: string;
  name?: string;
  source_modules?: string[];
  graph_props?: Record<string, unknown>;
  highlights?: Record<string, unknown>;
  edge_count?: number;
  sample_edges?: { kind?: string; src_id?: string; dst_id?: string; props?: Record<string, unknown> }[];
};

export type Asset = {
  asset_id: string;
  graph_node_id: string;
  canonical_key: string;
  display_name?: string;
  cloud?: string;
  resource_type?: string;
  region?: string;
  is_internet_exposed?: boolean | null;
  props?: Record<string, unknown>;
  normalized?: NormalizedAssetPreview;
};

export type AssetFacets = {
  total: number;
  internet_exposed: number;
  by_cloud: Record<string, number>;
  by_resource_type: Record<string, number>;
  by_category: Record<string, number>;
  categories: { id: string; label: string }[];
};

export type Finding = {
  fingerprint: string;
  source: string;
  rule_id: string;
  title: string;
  description?: string;
  severity: string;
  canonical_key?: string;
  trust_graph_node_ids?: string[];
  path_edges?: GraphEdge[];
  related_assets?: Asset[];
};

export type FindingFacets = {
  total: number;
  by_severity: Record<string, number>;
  top_rules: { rule_id: string; count: number }[];
};

export type GraphNode = {
  node_id: string;
  kind?: string;
  name?: string;
  cloud?: string;
  resource_type?: string;
  props?: Record<string, unknown>;
};

export type GraphEdge = {
  edge_id: string;
  kind?: string;
  src_id: string;
  dst_id: string;
  props?: Record<string, unknown>;
};

export type LoadResult = {
  assets: number;
  misconfig_findings: number;
  combo_findings: number;
  nodes: number;
  edges: number;
};

export type DemoFixture = "aws" | "gcp" | "both" | "enterprise";

export type AssetSort = "name" | "type" | "cloud" | "region" | "exposed";
export type FindingSort = "severity" | "title" | "rule";
export type SortOrder = "asc" | "desc";

export function loadDemo(fixture: DemoFixture) {
  return request<LoadResult>("/demo/load", {
    method: "POST",
    body: JSON.stringify({ fixture }),
  });
}

export function resetDemo() {
  return request("/demo/reset", { method: "POST" });
}

export function getAssetFacets() {
  return request<AssetFacets>("/assets/facets");
}

export function getAssets(params?: {
  limit?: number;
  offset?: number;
  q?: string;
  cloud?: string;
  category?: string;
  resource_type?: string;
  internet_exposed?: boolean;
  sort?: AssetSort;
  order?: SortOrder;
}) {
  return request<Paginated<Asset>>(
    `/assets${qs({
      limit: params?.limit,
      offset: params?.offset,
      q: params?.q,
      cloud: params?.cloud,
      category: params?.category && params.category !== "all" ? params.category : undefined,
      resource_type: params?.resource_type,
      internet_exposed: params?.internet_exposed,
      sort: params?.sort,
      order: params?.order,
    })}`,
  );
}

export function getAsset(id: string) {
  return request<Asset>(`/assets/${id}`);
}

export type AssetJsonPackage = {
  portal_asset: Record<string, unknown>;
  normalized: Record<string, unknown> | null;
  neo4j_node: Record<string, unknown> | null;
  raw_collector: Record<string, unknown> | null;
  note: string | null;
};

export function getAssetJson(assetId: string) {
  return request<AssetJsonPackage>(`/assets/${encodeURIComponent(assetId)}/json`);
}

export function getAssetByGraphNode(graphNodeId: string) {
  return request<Asset>(`/assets/by-node/${encodeURIComponent(graphNodeId)}`);
}

export function getNeighborhood(nodeId: string, depth = 2) {
  return request<{ nodes: GraphNode[]; edges: GraphEdge[] }>(
    `/graph/nodes/${encodeURIComponent(nodeId)}/neighborhood?depth=${depth}`,
  );
}

export function getFindingFacets(source?: string) {
  return request<FindingFacets>(`/findings/facets${qs({ source })}`);
}

export function getFindings(params?: {
  source?: string;
  limit?: number;
  offset?: number;
  q?: string;
  severity?: string;
  rule_id?: string;
  sort?: FindingSort;
  order?: SortOrder;
}) {
  return request<Paginated<Finding>>(
    `/findings${qs({
      source: params?.source,
      limit: params?.limit,
      offset: params?.offset,
      q: params?.q,
      severity: params?.severity && params.severity !== "all" ? params.severity : undefined,
      rule_id: params?.rule_id,
      sort: params?.sort,
      order: params?.order,
    })}`,
  );
}

export function getFindingPath(fingerprint: string) {
  return request<{
    fingerprint: string;
    title?: string;
    description?: string;
    source?: string;
    node_ids: string[];
    edges: GraphEdge[];
    nodes: GraphNode[];
    path_edges?: GraphEdge[];
    related_assets: Asset[];
  }>(`/findings/${encodeURIComponent(fingerprint)}/path`);
}

export function assetRouteId(asset: Asset) {
  return asset.asset_id;
}

export type LearnStats = {
  tenant_id: string;
  postgres: {
    assets: number;
    findings: number;
    findings_cspm: number;
    findings_toxic_combo: number;
  };
  neo4j: {
    node_count: number;
    edge_count: number;
    nodes_by_kind: Record<string, number>;
    edges_by_kind: Record<string, number>;
  };
};

export type PostgresSchemaTable = {
  name: string;
  purpose: string;
  columns: { name: string; type: string; nullable: boolean; primary_key: boolean }[];
};

export type SqlLabResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  row_count: number;
  sql_executed: string;
};

export type LabQueryTemplate = {
  id: string;
  title: string;
  description: string;
  query: string;
  level?: "beginner" | "medium" | "advanced";
  category?: string;
};

export type CypherTemplate = LabQueryTemplate;

export type CypherLabResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  row_count: number;
  cypher_executed: string;
};

export function getLearnStats() {
  return request<LearnStats>("/learn/stats");
}

export type SecurityPosture = {
  score: number;
  grade: string;
  penalty_points: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  breakdown?: { factor: string; impact: number; detail: string }[];
  area_scores?: AreaScore[];
};

export type SecurityControl = {
  id: string;
  name: string;
  status: "active" | "inactive" | "disabled" | "optional";
  detail: string;
  frameworks?: string[];
  owner?: string;
  rollout?: "live" | "partial" | "planned" | string;
  rollout_note?: string;
};

export type AreaScore = { id: string; label: string; value: number };

export type SimulateFix = {
  id: string;
  title: string;
  severity: string;
  points: number;
  area: string;
  effort?: number;
};

export type SimulateResult = {
  base_score: number;
  projected_score: number;
  grade: string;
  applied_fixes: string[];
  points_gained: number;
  areas: AreaScore[];
  fixes: SimulateFix[];
  fixture_id?: string;
};

export type SecurityIdentity = {
  id: string;
  name: string;
  type: string;
  risk: string;
  reaches: number;
  detail: string;
};

export type WeeklyDigest = {
  summary: string;
  score_delta: number;
  score_now: number;
  score_week_ago: number;
  open_findings: number;
  top_fixes: { id: string; title: string; points: number }[];
};

export type ControlHealth = {
  status: string;
  passing: number;
  failing: number;
  checks: { id: string; name: string; status: string; detail: string }[];
  generated_at: string;
};

export type FixturesManifest = {
  fixtures: { id: string; label?: string }[];
  active_fixture?: string;
  default_fixture?: string;
};

export function getFixturesManifest() {
  return request<FixturesManifest>("/fixtures");
}

export type MeResponse = {
  username?: string;
  groups: string[];
  role: "admin" | "viewer" | string;
};

export function getMe() {
  return request<MeResponse>("/me");
}

export type SecurityOverview = {
  status: string;
  role: string;
  generated_at: string;
  active_fixture?: string;
  asset_count?: number;
  posture?: SecurityPosture;
  controls_summary?: { active: number; total: number };
  aggregates: {
    total_events: number;
    successful_logins: number;
    failed_logins: number;
    suspicious_activities: number;
    blocked_requests: number;
    detected_vulnerabilities: number;
    vulnerabilities_by_severity: Record<string, number>;
    unauthorized_api_4xx: number;
    events_by_day: { date: string; count: number }[];
    severity_distribution: Record<string, number>;
    top_event_types: { event_type: string; count: number }[];
  };
  metrics: {
    api_traffic: { ts: string; value: number }[];
    waf_blocked_total?: number;
    metrics_series?: {
      api_4xx?: { ts: string; value: number }[];
      api_5xx?: { ts: string; value: number }[];
      lambda_invocations?: { ts: string; value: number }[];
      waf_blocked?: { ts: string; value: number }[];
    };
  };
};

export type SecurityEvent = {
  ts: string;
  event_type: string;
  severity: string;
  username?: string;
  detail?: string;
};

export function getSecurityOverview(since = "7d", fixture?: string) {
  return request<SecurityOverview>(`/security/overview${qs({ since, fixture })}`);
}

export function getSecurityControls() {
  return request<{
    controls: SecurityControl[];
    active_count: number;
    generated_at: string;
  }>("/security/controls");
}

export function getSecurityControlHealth() {
  return request<ControlHealth>("/security/control-health");
}

export function getSecurityAlerts(since = "7d", limit = 30) {
  return request<{ items: SecurityEvent[]; total: number; generated_at: string }>(
    `/security/alerts${qs({ since, limit })}`,
  );
}

export type FindingTriageState = {
  items: Record<string, { status: string; note?: string; updated_at?: string; updated_by?: string }>;
  updated_at?: string | null;
};

export function getFindingTriage() {
  return request<FindingTriageState>("/findings/triage");
}

export function postSecuritySimulate(fixture: string, fixIds: string[]) {
  return request<SimulateResult>(`/security/simulate${qs({ fixture })}`, {
    method: "POST",
    body: JSON.stringify({ fix_ids: fixIds }),
  });
}

export function getPostureHistory(fixture: string) {
  return request<{ fixture_id: string; series: { date: string; label: string; score: number }[] }>(
    `/security/posture-history${qs({ fixture })}`,
  );
}

export function getSecurityHeartbeat() {
  return request<{ cells: { status: string; label: string; ts: string }[]; interval_minutes: number }>(
    "/security/heartbeat",
  );
}

export function getSecurityIdentities() {
  return request<{ items: SecurityIdentity[] }>("/security/identities");
}

export function getWeeklyDigest(fixture?: string) {
  return request<WeeklyDigest>(`/security/digest${qs({ fixture })}`);
}

export function getControlEvidence(controlId: string) {
  return request<{ sha256: string; generated_at: string; checks: unknown[]; evidence_id: string }>(
    `/security/controls/${encodeURIComponent(controlId)}/evidence`,
  );
}

export function updateFindingTriage(
  fingerprint: string,
  body: { status: string; note?: string },
) {
  return request<FindingTriageState>(`/findings/triage/${encodeURIComponent(fingerprint)}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getSecurityUsage() {
  return request<{
    requests_this_minute: number;
    limit_per_minute: number;
    window: string;
  }>("/security/usage");
}

export function getMySecurityActivity(since = "30d") {
  return request<{ username: string; items: SecurityEvent[]; total: number }>(
    `/security/my-activity${qs({ since })}`,
  );
}

export function getSecurityEvents(params?: {
  since?: string;
  limit?: number;
  severity?: string;
  event_type?: string;
  q?: string;
}) {
  return request<{ items: SecurityEvent[]; total: number }>(
    `/security/events${qs({
      since: params?.since,
      limit: params?.limit,
      severity: params?.severity,
      event_type: params?.event_type,
      q: params?.q,
    })}`,
  );
}

export type InventoryFixtureId = "aws" | "gcp" | "both" | "enterprise";

export type PipelineStage = { stage: string; title: string; detail: string };

export type InventoryFixtureMeta = {
  id: string;
  label: string;
  normalized_file: string | null;
  raw_file: string | null;
  load_fixture_key: string;
};

export type InventoryBundle = {
  fixture_id: string;
  label: string;
  load_fixture_key: string;
  pipeline: PipelineStage[];
  raw?: Record<string, unknown>;
  normalized?: Record<string, unknown>;
};

export type InventoryBothPayload = {
  fixture_id: "both";
  label: string;
  load_fixture_key: string;
  pipeline: PipelineStage[];
  clouds: InventoryBundle[];
};

export function getInventoryFixtures() {
  return request<{ fixtures: InventoryFixtureMeta[]; pipeline: PipelineStage[] }>(
    "/learn/inventory/fixtures",
  );
}

export function getInventoryPayload(fixture: InventoryFixtureId, previewLimit = 25) {
  return request<InventoryBundle | InventoryBothPayload>(
    `/learn/inventory${qs({ fixture, preview_limit: previewLimit })}`,
  );
}

export function getPostgresSchema() {
  return request<{ tables: PostgresSchemaTable[] }>("/learn/postgres/schema");
}

export function getPostgresSample(table: "assets" | "findings", limit = 10) {
  return request<{ table: string; limit: number; rows: Record<string, unknown>[] }>(
    `/learn/postgres/sample${qs({ table, limit })}`,
  );
}

export function runSqlLab(sql: string) {
  return request<SqlLabResult>("/learn/sql", { method: "POST", body: JSON.stringify({ sql }) });
}

export function getSqlTemplates() {
  return request<{ templates: LabQueryTemplate[] }>("/learn/sql/templates");
}

export function getCypherTemplates() {
  return request<{ templates: CypherTemplate[]; tenant_id: string }>("/learn/cypher/templates");
}

export function runCypherLab(cypher: string) {
  return request<CypherLabResult>("/learn/cypher", { method: "POST", body: JSON.stringify({ cypher }) });
}
