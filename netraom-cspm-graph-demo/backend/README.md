# CSPM Graph Demo API

FastAPI service: ingest fixtures → Neo4j + Postgres, misconfig rules, toxic-combo evaluation.

Python deps are vendored in `../vendor/` (see `vendor/README.md`).

Local run (monorepo siblings required):

```bash
cd backend
pip install -e ".[dev]"
export DATABASE_URL=postgresql+psycopg://demo:demo@localhost:5433/cspm_demo
export NEO4J_URI=bolt://localhost:7687 NEO4J_PASSWORD=changeme
uvicorn app.main:app --reload
```
