#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Enterprise migrations"
pnpm db:migrate:enterprise

echo "==> Enterprise data seed (idempotent)"
DATA_DATABASE_URL="${DATA_DATABASE_URL:-postgresql://auditlens:auditlens@localhost:54330/auditlens_data_demo}" \
  pnpm exec tsx apps/data-plane/src/seed-enterprise.ts

echo "Done. Restart APIs if running: pnpm dev:apps"
