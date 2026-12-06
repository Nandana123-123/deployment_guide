# Option menu 3: data, relational and graph

The demo uses Postgres (tables) and Neo4j (graph). Neither has to be recreated as-is.

| Need | Option | Idle cost | Pick this if | Trap |
|---|---|---|---|---|
| Raw and normalized JSON | **S3** (prefix by tenant/date) | ~0 | Always: it is your source of truth and cheapest | Keep it private; lifecycle old objects |
| Query tables | **Athena** over S3 (JSON/Parquet) | pay per scan | Ad-hoc SQL, learning data lakes | Scans cost money on big data; partition by prefix |
| Query tables | **DynamoDB on-demand** | ~0 | Key-based lookups (asset by id, findings by asset) | Hard to do ad-hoc joins; design keys first |
| Query tables | **DuckDB or SQLite** file in S3/Lambda | ~0 | Small data, familiar SQL | Single-writer; concurrency limited |
| Query tables | **Aurora Serverless v2 / RDS Postgres** | per hour | You need real SQL + connections | The expensive option; a minimum-capacity cluster still costs; use it briefly, with a teardown time |
| Graph | **NetworkX in memory**, graph as JSON in S3 | ~0 | The demo's pattern engine already does this | Memory limit and load time as data grows |
| Graph | **Postgres tables** (nodes/edges) with recursive CTEs | per hour if RDS | You already have Postgres | Query complexity |
| Graph | **Neo4j on a small instance** | per hour | You want to keep the Cypher labs | Always-on cost; stop outside working hours; secure the ports |
| Graph | **Neptune** | high | Out of scope for PoC | Expensive base cost |

## Guidance
- Decide the **read pattern first** (what does the UI ask?) and choose the cheapest store that serves it.
- Keep raw → normalized → graph as separate steps; it makes debugging far easier.
- Idempotent loads: re-running a load should not duplicate data.

## Security
Encrypt at rest, block public access, least-privilege access per function, never expose database ports to the internet.
