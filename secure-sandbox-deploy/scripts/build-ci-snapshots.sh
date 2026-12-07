#!/usr/bin/env bash
# Build lambda snapshot JSON for CI / pytest (not committed; see secure-sandbox-deploy/.gitignore).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEMO="${ROOT}/netraom-cspm-graph-demo"
OUT="${ROOT}/secure-sandbox-deploy/lambda/api/data/snapshots"
GEN="${ROOT}/secure-sandbox-deploy/scripts/generate_snapshot.py"

mkdir -p "${OUT}"

python "${GEN}" \
  --demo-root "${DEMO}" \
  --fixture-id aws \
  --fixture aws_toxic_ssh_bucket.json \
  --out "${OUT}/aws.json"

python "${GEN}" \
  --demo-root "${DEMO}" \
  --fixture-id enterprise \
  --fixture-key enterprise \
  --out "${OUT}/enterprise.json"

echo "CI snapshots ready in ${OUT}"