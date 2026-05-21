#!/usr/bin/env bash
# Creates/updates DNS CNAME records for the AuditLens Cloudflare Tunnel.
# Requires: CF_API_TOKEN with Zone.DNS Edit on siliktech.com
set -euo pipefail

ZONE_NAME="${ZONE_NAME:-siliktech.com}"
TUNNEL_ID="${TUNNEL_ID:-1e04114f-82f2-4c29-8042-dcf6289de13b}"
CF_API_TOKEN="${CF_API_TOKEN:?Set CF_API_TOKEN}"

TUNNEL_CNAME="${TUNNEL_ID}.cfargotunnel.com"
ZONE_ID=$(curl -sS -H "Authorization: Bearer ${CF_API_TOKEN}" \
  "https://api.cloudflare.com/client/v4/zones?name=${ZONE_NAME}" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['result'][0]['id'])")

upsert_cname() {
  local name="$1"
  local existing
  existing=$(curl -sS -H "Authorization: Bearer ${CF_API_TOKEN}" \
    "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records?type=CNAME&name=${name}.${ZONE_NAME}")
  local record_id
  record_id=$(echo "$existing" | python3 -c "import sys,json; r=json.load(sys.stdin)['result']; print(r[0]['id'] if r else '')")

  local payload
  payload=$(python3 -c "import json; print(json.dumps({'type':'CNAME','name':'${name}','content':'${TUNNEL_CNAME}','proxied':True,'ttl':1}))")

  if [[ -n "$record_id" ]]; then
    curl -sS -X PUT -H "Authorization: Bearer ${CF_API_TOKEN}" -H "Content-Type: application/json" \
      "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records/${record_id}" \
      -d "$payload" | python3 -c "import sys,json; d=json.load(sys.stdin); assert d['success'], d"
    echo "Updated ${name}.${ZONE_NAME}"
  else
    curl -sS -X POST -H "Authorization: Bearer ${CF_API_TOKEN}" -H "Content-Type: application/json" \
      "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records" \
      -d "$payload" | python3 -c "import sys,json; d=json.load(sys.stdin); assert d['success'], d"
    echo "Created ${name}.${ZONE_NAME}"
  fi
}

for host in auditlens auditlens-control auditlens-data; do
  upsert_cname "$host"
done

echo "DNS ready. Tunnel target: ${TUNNEL_CNAME}"
