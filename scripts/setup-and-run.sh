#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Starting PostgreSQL (Docker)"
docker compose up -d postgres-control postgres-data

echo "==> Waiting for databases..."
until docker compose exec -T postgres-control pg_isready -U auditlens -d auditlens_control >/dev/null 2>&1; do sleep 1; done
until docker compose exec -T postgres-data pg_isready -U auditlens -d auditlens_data_demo >/dev/null 2>&1; do sleep 1; done

echo "==> Installing dependencies"
pnpm install

echo "==> Building packages"
pnpm --filter @auditlens/shared build
pnpm --filter @auditlens/auth build
pnpm --filter @auditlens/control-db build
pnpm --filter @auditlens/data-db build

echo "==> Running migrations"
pnpm --filter @auditlens/control-db migrate
DATA_DATABASE_URL=postgresql://auditlens:auditlens@localhost:54330/auditlens_data_demo \
  pnpm --filter @auditlens/data-db migrate

echo "==> Seeding demo data"
pnpm --filter @auditlens/control-plane seed
DATA_DATABASE_URL=postgresql://auditlens:auditlens@localhost:54330/auditlens_data_demo \
  pnpm --filter @auditlens/data-plane seed

echo ""
echo "==> AuditLens is ready to start"
echo "    Run: pnpm dev:apps"
echo "    Web:  http://localhost:3020"
echo "    Login: assistant@demo.edu / AuditLens2025!"
echo ""
