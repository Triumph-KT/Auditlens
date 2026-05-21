#!/usr/bin/env bash
# Build and run AuditLens for production behind Cloudflare Tunnel.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "Building and starting Docker stack..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.cloudflare.yml up -d --build

if [[ -z "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]]; then
  echo "Set CLOUDFLARE_TUNNEL_TOKEN to run the tunnel connector (see deploy/README.md)."
  exit 0
fi

echo "Starting Cloudflare Tunnel..."
exec cloudflared tunnel run --token "${CLOUDFLARE_TUNNEL_TOKEN}"
