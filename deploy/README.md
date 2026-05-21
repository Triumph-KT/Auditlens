# AuditLens — Cloudflare production

Public URLs:

| Service | URL |
|---------|-----|
| Web UI | https://auditlens.siliktech.com |
| Control plane API | https://control.auditlens.siliktech.com |
| Data plane API | https://data.auditlens.siliktech.com |

## Prerequisites

- Docker Desktop
- `cloudflared` CLI
- Cloudflare API token with **Zone.DNS Edit** (and tunnel management if recreating the tunnel)

## One-time setup

1. Store your tunnel token locally (never commit):

   ```bash
   export CLOUDFLARE_TUNNEL_TOKEN='your-tunnel-token'
   ```

2. Sync DNS (optional if records already exist):

   ```bash
   export CF_API_TOKEN='your-cloudflare-api-token'
   ./deploy/setup-cloudflare-dns.sh
   ```

## Run

```bash
export CLOUDFLARE_TUNNEL_TOKEN='...'
./deploy/start-production.sh
```

Or run the tunnel in a separate terminal after Docker is up:

```bash
cloudflared tunnel run --token "$CLOUDFLARE_TUNNEL_TOKEN"
```

## Demo login

- URL: https://auditlens.siliktech.com/login
- Email: `supervisor@demo.edu`
- Password: `AuditLens2025!`

If the control DB was seeded before production URLs were set, update the demo client endpoint:

```sql
UPDATE clients SET data_plane_endpoint = 'https://data.auditlens.siliktech.com' WHERE slug = 'demo-university';
```
