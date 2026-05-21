# AuditLens

Enterprise multi-tenant media kit audit platform with **split-plane architecture**: your control plane (SaaS) manages accounts and subscriptions; each client's **data plane** holds all borrower, kit, and audit data on infrastructure they control.

**Full workflow guide:** See [WORKFLOW.md](./WORKFLOW.md) for every feature, how they connect, desk/supervisor flows, APIs, and diagrams.

## Architecture

```
Browser (Next.js)
    ├── Control Plane API  → clients, users, tiers, usage analytics
    └── Data Plane API     → kits, borrowers, audits, alerts, custody (client-owned DB)
```

**Zero-trust data boundary:** AuditLens signs short-lived data-plane tokens but never stores audit payloads on the control plane.

## Quick start (local laptop)

**Requirements:** Node 22+, pnpm 9+, Docker Desktop

```bash
chmod +x scripts/setup-and-run.sh
./scripts/setup-and-run.sh
```

In a second terminal:

```bash
pnpm dev:apps
```

Open **http://localhost:3020**

| Role | Email | Password |
|------|-------|----------|
| Desk assistant | assistant@demo.edu | AuditLens2025! |
| Supervisor | supervisor@demo.edu | AuditLens2025! |
| IT admin | itadmin@demo.edu | AuditLens2025! |

### Demo scan values (desk workflow)

1. Staff: `STAFF-SAM-001`
2. Borrower: `U12345678`
3. Kit: `KIT-CAM-A01`

## Services

| Service | Port | Description |
|---------|------|-------------|
| Web | 3020 | Next.js UI — desk, dashboard, admin |
| Control plane | 4001 | Auth, users, analytics, provisioning |
| Data plane | 4002 | Audits, kits, borrowers, alerts, export |
| Postgres (control) | 54320 | SaaS metadata |
| Postgres (data) | 54330 | Client audit data |

## Enterprise features

- **Split-plane auth** — CP login → scoped 15-min DP JWT; institutional OIDC callback stub
- **Institutional patron lookup** — local DB first, then university directory sync (demo Alma IDs: `U99999999`)
- **Unique assets at scale** — item families (shared checklist) + individual units (`asset_tag`, serial)
- **Alma / CSV import** — sync catalog from existing ILS; supervisor quick-register unknown scans
- **Reservations** — manual + REST sync from client booking website
- **Active loans & extensions** — due dates, supervisor extend from Timeline
- **Supervisor Timeline** — fleet view, per-asset hand-offs, per-user history, line/bar charts
- **Three tiers** — assistant (desk only), supervisor (reports + alerts), IT admin (users + full export)
- **Check-out / check-in** — custody chain per physical unit
- **Component status** — intact, missing, damaged (checkout blocked on issues)

### Supervisor UI (after login as supervisor@demo.edu)

| Page | Path |
|------|------|
| Inventory & registration | `/supervisor/inventory` |
| Reservations | `/supervisor/reservations` |
| Timeline & analytics | `/supervisor/timeline` |

### Apply enterprise DB (existing installs)

```bash
./scripts/apply-enterprise.sh
```

## Production deployment

**Live demo:** https://auditlens.siliktech.com (Cloudflare Tunnel + Docker on host)

| Service | URL |
|---------|-----|
| Web | https://auditlens.siliktech.com |
| Control plane | https://control.auditlens.siliktech.com |
| Data plane | https://data.auditlens.siliktech.com |

See [deploy/README.md](./deploy/README.md) for tunnel and DNS setup.

For multi-tenant SaaS beyond the demo tunnel:

1. Deploy control plane + control DB to your cloud (e.g. Fly.io, Railway, AWS).
2. Per client: deploy data plane Docker image + Postgres on their VPS or on-prem.
3. Set `DATA_PLANE_JWT_SECRET` on client data plane (from provision output).
4. Point `data_plane_endpoint` on client record to their URL.
5. Set production secrets: `CONTROL_PLANE_JWT_SECRET`, `CONTROL_PLANE_ENCRYPTION_KEY`, `PLATFORM_ADMIN_KEY`.

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.cloudflare.yml up -d --build
```

## Testing

```bash
# After dev:apps is running
pnpm test:e2e
```

## Provision a new client

```bash
PLATFORM_ADMIN_KEY=dev-platform-admin-key pnpm provision:client \
  "State University Media" "https://media-data.state.edu" "admin@state.edu" "SecurePass123!" "Campus IT"
```

Give the returned `dataPlaneJwtSecret` to the client's IT team only.

## Project structure

```
apps/
  web/              Next.js frontend
  control-plane/    Hono API (your SaaS)
  data-plane/       Hono API (client deployable)
packages/
  shared/           Types, validation
  auth/             JWT, encryption, passwords
  control-db/       Control plane schema
  data-db/          Data plane schema
```

## License

Proprietary — Demo University deployment included for evaluation.
