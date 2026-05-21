# AuditLens — Complete Application Workflow & Feature Guide

This document explains **everything** built in AuditLens: what each part does, how features connect, and how data flows from login through desk audits to supervisor analytics. It is written for demos, onboarding, and handoff to IT or management.

---

## Table of contents

1. [What AuditLens is](#1-what-auditlens-is)
2. [Split-plane architecture](#2-split-plane-architecture)
3. [Who uses the system](#3-who-uses-the-system)
4. [Authentication & session model](#4-authentication--session-model)
5. [Data model & how entities connect](#5-data-model--how-entities-connect)
6. [End-to-end desk workflow (assistants)](#6-end-to-end-desk-workflow-assistants)
7. [Check-out vs check-in & custody](#7-check-out-vs-check-in--custody)
8. [Inventory, families & unique assets](#8-inventory-families--unique-assets)
9. [Borrowers & institutional directory](#9-borrowers--institutional-directory)
10. [Reservations](#10-reservations)
11. [Loans, due dates & extensions](#11-loans-due-dates--extensions)
12. [Supervisor surfaces](#12-supervisor-surfaces)
13. [IT administration](#13-it-administration)
14. [Integrations (Alma, CSV, external reservations)](#14-integrations-alma-csv-external-reservations)
15. [Alerts & issue handling](#15-alerts--issue-handling)
16. [Control plane analytics (no PII)](#16-control-plane-analytics-no-pii)
17. [Multi-tenant provisioning](#17-multi-tenant-provisioning)
18. [API reference map](#18-api-reference-map)
19. [Web application routes](#19-web-application-routes)
20. [How it all interconnects (master diagram)](#20-how-it-all-interconnects-master-diagram)

---

## 1. What AuditLens is

AuditLens digitizes the **paper audit trail** used at media centers when equipment is checked out and checked in. It is designed for:

- **Speed:** barcode scanner drives the UI (keyboard wedge — scan + Enter).
- **Accuracy:** dynamic checklists per kit family; checkout blocked if items are missing or damaged.
- **Accountability:** every audit ties to staff ID, borrower ID, and a unique physical asset.
- **Privacy:** sensitive borrower and audit data live on infrastructure the **client** controls, not on AuditLens’s SaaS servers.

It is also a **multi-tenant product**: one codebase serves many universities; each client gets their own data plane.

---

## 2. Split-plane architecture

AuditLens is intentionally split into two planes that use **separate PostgreSQL databases** and **separate API servers**.

```mermaid
flowchart TB
  subgraph browser [User Browser]
    Web[Next.js Web App :3020]
  end

  subgraph your_cloud [Your Cloud - Control Plane :4001]
    CPDB[(auditlens_control)]
    CPAPI[Auth · Users · Analytics · Provision]
  end

  subgraph client_infra [Client Infrastructure - Data Plane :4002]
    DPDB[(auditlens_data)]
    DPAPI[Assets · Borrowers · Audits · Loans · Reservations]
  end

  Web -->|email/password login| CPAPI
  Web -->|15-min scoped JWT| DPAPI
  CPAPI --> CPDB
  DPAPI --> DPDB
  CPAPI -.->|signs DP token only; never reads audit rows| DPAPI
```

| Plane | Who owns it | What it stores | What it never stores |
|-------|-------------|----------------|----------------------|
| **Control plane** | AuditLens (you) | Clients, staff accounts, tiers, subscription, usage event counts | Borrower names, audit records, kit condition details |
| **Data plane** | Client IT (on-prem or VPS) | Borrowers, assets, audits, reservations, loans, alerts | Billing logic (that stays on control plane) |

**Why this matters for sales:** You can say *“We host the app; you host the student data.”* University compliance teams care about this distinction.

---

## 3. Who uses the system

Three **user tiers** are defined on the control plane and enforced on the data plane via JWT claims.

| Tier | Typical person | Control plane | Data plane |
|------|----------------|---------------|------------|
| **Assistant** | Student worker at the desk | Login only | Create audits at desk; **cannot** view history, fleet, or exports |
| **Supervisor** | Media center manager | Login + usage analytics | Full read: audits, alerts, timeline, inventory, reservations; can register assets and extend loans |
| **IT admin** | Campus IT / media IT | Login + user management | Everything supervisor has, plus full JSON export and CP user CRUD |

After login, the web app routes users:

- **Assistant** → `/desk` (audit workflow only).
- **Supervisor / IT admin** → `/dashboard` (and supervisor tools in the nav).

Demo accounts (password `AuditLens2025!`):

| Email | Tier |
|-------|------|
| `assistant@demo.edu` | assistant |
| `supervisor@demo.edu` | supervisor |
| `itadmin@demo.edu` | it_admin |

---

## 4. Authentication & session model

### 4.1 Local login (primary path today)

```mermaid
sequenceDiagram
  participant Web
  participant CP as Control Plane
  participant DP as Data Plane

  Web->>CP: POST /auth/login {email, password}
  CP->>CP: Verify user + active client/subscription
  CP-->>Web: Control plane JWT (24h) + user profile + dataPlaneEndpoint URL

  Web->>CP: POST /auth/data-plane-token (Bearer CP JWT)
  CP->>CP: Decrypt per-tenant secret (AES)
  CP-->>Web: Data plane JWT (15 min)

  Web->>DP: All audit/inventory calls (Bearer DP JWT)
```

**What gets stored in the browser:** `localStorage` key `auditlens_session` containing:

- `cpToken` — for control-plane calls (analytics, user admin).
- `dpToken` — for all client data operations.
- `dpEndpoint` — URL of this client’s data plane (e.g. `http://localhost:4002`).
- `user` — profile including `tier`, `staffBarcodeId`, `clientName`.

**Token refresh:** Every 12 minutes the web app silently calls `/auth/data-plane-token` again so desk sessions do not die mid-shift.

**Tenant binding:** The data plane JWT includes `clientId` = client **slug** (e.g. `demo-university`). The data plane rejects tokens whose `clientId` does not match its configured `DATA_PLANE_CLIENT_ID`.

### 4.2 Institutional login (OIDC-shaped stub)

For universities that use central identity (SSO):

- **Control plane:** `POST /auth/institutional/oidc/callback` accepts `{ email, subjectId, displayName, clientSlug }`.
- Links the IdP `subjectId` to an existing AuditLens user; returns CP + DP tokens like normal login.
- **Listing:** `GET /auth/institutional/providers?client=demo-university` describes configured providers.

Staff identity is still **provisioned** on the control plane (you know *who* can open the app). The IdP only proves *who they are* at login time.

### 4.3 Patron / borrower identity (data plane only)

Borrower PII **never** goes through the control plane. When a patron card is scanned:

1. Data plane looks up `borrowers` table locally.
2. If missing, it can call an **institutional directory** adapter (demo: hard-coded Alma-style IDs like `U99999999`).
3. On match, it **inserts** a borrower row with `source: alma` and returns it to the desk.

This mirrors how real deployments would use the university’s IT API or Alma patron API **only on the client’s server**.

---

## 5. Data model & how entities connect

### 5.1 Control plane tables

| Table | Purpose |
|-------|---------|
| `clients` | Tenant: name, slug, subscription, `data_plane_endpoint`, encrypted DP JWT secret |
| `users` | Staff login: email, password hash, tier, optional `staff_barcode_id` |
| `usage_logs` | Event counts: login, audit_started, audit_completed, etc. (no audit payload) |
| `platform_admins` | AuditLens operators (provision new clients) |
| `client_auth_providers` | OIDC/SAML/LDAP config per client (encrypted) |

### 5.2 Data plane — core audit model (original)

| Table | Purpose |
|-------|---------|
| `kits` | Legacy kit blueprints (still supported) |
| `kit_components` | Checklist lines tied to `kits` |
| `audit_records` | One row per check-out or check-in event |
| `checked_components` | Per-component status on that audit |
| `custody_chain` | Per kit/asset: is it out? who has it? due date? |
| `supervisor_alerts` | Issues flagged on an audit |
| `borrowers` | Patron records (barcode = `borrower_id`) |

### 5.3 Data plane — enterprise extensions

| Table | Purpose |
|-------|---------|
| `item_families` | **Template:** “Canon C300 family” — shared checklist + default loan days |
| `family_components` | Checklist blueprint for a family |
| `assets` | **Unique physical unit:** `asset_tag` (barcode), serial, links to one family |
| `active_loans` | Current checkout: borrower, `due_at`, link to audit record |
| `loan_extensions` | History when supervisor extends a due date |
| `reservations` | Future booking window (manual or synced from client website) |
| `pending_registrations` | Unknown barcode scanned at desk — awaiting supervisor approval |
| `integration_configs` | Alma, CSV, patron API connection metadata |
| `sync_runs` | Log of import jobs |

### 5.4 Entity relationship (conceptual)

```mermaid
erDiagram
  item_families ||--o{ family_components : has
  item_families ||--o{ assets : has_units
  assets ||--o| active_loans : may_be_on_loan
  assets ||--o{ reservations : may_be_reserved
  assets ||--o{ audit_records : audited_via_asset_tag
  audit_records ||--o{ checked_components : contains
  audit_records ||--o{ supervisor_alerts : may_trigger
  borrowers ||--o{ audit_records : borrows
  borrowers ||--o{ reservations : books
  active_loans ||--o{ loan_extensions : extended
```

**Key idea:** Scanning always targets an **`asset_tag`** (unique unit). The **family** supplies the checklist template. Many units can share one family (e.g. two Canon kits = `KIT-CAM-A01` and `KIT-CAM-A02` under `FAM-CANON-C300`).

---

## 6. End-to-end desk workflow (assistants)

**URL:** `/desk`  
**Hardware:** USB barcode scanner (acts as keyboard + Enter).

### Steps

| Step | Scan / action | API | What happens |
|------|---------------|-----|----------------|
| 1 | Choose **Check-out** or **Check-in** | — | Sets `auditType` for the session |
| 2 | Scan **staff ID** | `POST /staff/validate` | Validates barcode; for assistants, should match assigned `staff_barcode_id` |
| 3 | Scan **borrower ID** | `GET /borrowers/lookup/:id` | Local DB → optional institutional sync |
| 4 | Scan **asset tag** | `GET /kits?barcode=` or `GET /assets/lookup/:tag` | Loads family checklist; **404** if not registered |
| 5 | **Inspect** | UI only | Mark each component: Intact / Missing / Damaged |
| 6 | **Submit** | `POST /audits` | Writes audit + updates custody + loan + alerts |

### Unknown asset at desk

If step 4 returns **404**:

1. Desk calls `POST /assets/register-request` with the scanned tag.
2. Assistant sees: *“Asset not registered. A supervisor has been notified.”*
3. Supervisor approves in **Inventory** (see §12).

### Scanner UX rules

- One hidden text input stays focused; each scan fills the buffer; **Enter** submits.
- No mouse required for the happy path.
- Progress bar shows: Staff → Borrower → Asset → Inspect → Done.

---

## 7. Check-out vs check-in & custody

### Check-out

When an audit is submitted as `checkout`:

1. **Validation:** All required components present in payload; none `missing` or `damaged` (otherwise **422 blocked**).
2. **Conflict:** Asset must not already have an active loan.
3. **Writes:**
   - `audit_records` row (with `asset_tag`, `kit_id`, staff, borrower).
   - `checked_components` rows.
   - `active_loans` row: `checked_out_at`, `due_at` = now + family `default_loan_days`.
   - `custody_chain` updated: `is_out = true`, `current_borrower_id`, `due_at`.
   - `assets.status` → `checked_out`.
4. **Reservation:** If a confirmed reservation exists for same asset + borrower, status → `checked_out`.
5. **Alerts:** If any component not intact on check-**in**, alerts are created (see §15).

### Check-in

When submitted as `checkin`:

1. Asset **must** be on active loan.
2. Writes audit + components; may create alerts if damage/missing found.
3. `active_loans` marked inactive; `returned_at` set.
4. `custody_chain`: `is_out = false`, check-in record linked.
5. `assets.status` → `available`.

### Chain of custody query

Supervisors can trace one asset over time:

- `GET /audits/custody/:kitOrAssetTag`
- Timeline page: **By asset** tab loads `GET /timeline/asset/:tag`

This answers: *“Who had this camera before it came back broken?”*

---

## 8. Inventory, families & unique assets

**URL:** `/supervisor/inventory`

### Concepts

| Concept | Example | Role |
|---------|---------|------|
| **Family** | `FAM-CANON-C300` | Defines checklist + default loan length |
| **Asset** | `KIT-CAM-A02` | One barcode = one physical bag in the real world |
| **Serial / label** | `SN-C300-002` | Human-readable unit identity for supervisors |

### Supervisor actions

| Action | API | Result |
|--------|-----|--------|
| Quick register | `POST /assets` | New unit under existing family |
| Approve desk pending scan | `POST /assets/registrations/:id/approve` | Creates asset from `pending_registrations` |
| View fleet status | `GET /timeline/fleet` | Table: tag, family, status, current loan |
| Sync from Alma (demo) | `POST /integrations/alma/sync` | Upserts catalog from integrated ILS |
| Import CSV | `POST /integrations/csv/import` | Bulk create assets by tag + family code |

### Why families + assets matter

Universities already assign **unique IDs per unit** in Alma or similar systems. AuditLens maps:

- **Family** = “what’s supposed to be in the bag” (checklist).
- **Asset tag** = “this specific bag” (custody, reservations, audits).

Desk scans the **asset tag**, not an abstract kit name.

---

## 9. Borrowers & institutional directory

| Field | Meaning |
|-------|---------|
| `borrower_id` | Barcode on student ID (e.g. `U12345678`) |
| `display_name` | Shown on desk after scan |
| `source` | `local`, `alma`, `manual`, etc. |
| `external_id` | ID in upstream system |
| `institutional_email` | From directory sync |

**Lookup flow:**

```
Scan borrower_id
    → GET /borrowers/lookup/:id?sync=true
        → Found locally? return
        → Else institutional directory (demo: U99999999, U55555555)
        → Else 404
```

IT admins can still `POST /borrowers` to pre-load rosters.

---

## 10. Reservations

**URL:** `/supervisor/reservations`

Reservations represent **future** use — often created on the university’s existing booking website. AuditLens does not replace that website; it **syncs or mirrors** bookings so the desk knows what to expect.

| Source | How it enters AuditLens |
|--------|-------------------------|
| **Manual** | Supervisor form → `POST /reservations` |
| **External API** | Client middleware → `POST /reservations/sync` (batch upsert) |

| Field | Role |
|-------|------|
| `asset_tag` | Which unit is reserved |
| `borrower_id` | Who booked it |
| `starts_at` / `ends_at` | Window |
| `status` | `confirmed`, `checked_out`, `cancelled`, etc. |
| `external_ref` | ID from client booking system |

On **checkout**, if a matching confirmed reservation exists, it flips to `checked_out`.

Supervisors can **cancel** via `PATCH /reservations/:id` with `status: cancelled`.

---

## 11. Loans, due dates & extensions

Every successful **checkout** creates an `active_loans` row:

| Field | Meaning |
|-------|---------|
| `checked_out_at` | When desk completed checkout audit |
| `due_at` | Default: checkout time + family `default_loan_days` |
| `extension_count` | How many times supervisor extended |
| `is_active` | Until check-in completes |

### Extending a loan

**URL:** `/supervisor/timeline` → **By asset** tab

1. Load asset timeline (shows active loan + due date).
2. Supervisor enters extra days → `POST /loans/:assetTag/extend` with `newDueAt`.
3. System appends `loan_extensions` audit row and updates `active_loans.due_at`.

### Overdue visibility

- `GET /loans/overdue` — active loans where `due_at` < now.

---

## 12. Supervisor surfaces

### 12.1 Dashboard (`/dashboard`)

| Block | Data source | Purpose |
|-------|-------------|---------|
| Platform activity | Control plane `GET /analytics/usage` | Logins, audits started — **no PII** |
| Audit log table | Data plane `GET /audits` | Recent check-outs/check-ins |
| Open alerts | Data plane `GET /alerts?status=open` | Damaged/missing issues |
| Acknowledge | `PATCH /alerts/:id/acknowledge` | Clear from open queue |

### 12.2 Inventory (`/supervisor/inventory`)

Registration, pending scans, Alma sync, full asset table. See §8.

### 12.3 Reservations (`/supervisor/reservations`)

Create, list, cancel, sync. See §10.

### 12.4 Timeline & analytics (`/supervisor/timeline`)

Three tabs:

| Tab | API | What you see |
|-----|-----|--------------|
| **All devices** | `GET /timeline/fleet` | Fleet grid: tag, family, out/available, borrower, due |
| **By asset** | `GET /timeline/asset/:tag` | Full hand-off history + extend loan |
| **By user** | `GET /timeline/user/:borrowerId` | Everything one patron borrowed in date range |

**Charts** (same page):

| Chart | API | Insight |
|-------|-----|---------|
| Check-outs per day | `GET /timeline/analytics/heatmap` | Busy periods |
| Activity by hour | `hourly` bucket in same response | Desk staffing patterns |

Date range controlled by `?days=30` (or `from` / `to`).

---

## 13. IT administration

**URL:** `/admin` (IT admin tier only)

| Feature | Plane | API |
|---------|-------|-----|
| List/create CP users | Control | `GET/POST /users` |
| Show data plane URL | Display | From session |
| **Full data export** | Data | `GET /export/full` → JSON download |

Export includes borrowers, kits, assets, audits, components, alerts — for backups or migration.

---

## 14. Integrations (Alma, CSV, external reservations)

Configured in `integration_configs` on the data plane.

| Type | Endpoint | Behavior |
|------|----------|----------|
| `alma` | `POST /integrations/alma/sync` | Demo catalog sync → upsert assets under families |
| `csv` | `POST /integrations/csv/import` | Bulk `{ assetTag, familyCode, serial?, unitLabel? }` |
| `oidc_patron` | (via borrower lookup) | Patron directory on scan |
| Reservations | `POST /reservations/sync` | External booking system pushes rows |

`GET /integrations` and `GET /integrations/sync-history` let supervisors see status and last run.

**Production note:** Replace demo adapters with real Alma API keys and URLs stored in `config_json` on the client’s server only.

---

## 15. Alerts & issue handling

Created automatically when an audit has any component **not** `intact`:

| Condition | Severity | Typical scenario |
|-----------|----------|------------------|
| `damaged` | `critical` | Lens cracked on check-in |
| `missing` | `warning` | Cable not in bag |

| Checkout behavior | Check-in behavior |
|-------------------|-------------------|
| **Blocked** if missing/damaged before loan | Allowed; alerts supervisor for follow-up |

Supervisor workflow:

1. See alert on dashboard.
2. Acknowledge → `acknowledged`.
3. Resolve after physical follow-up → `resolved`.

Alerts tie to `record_id`, `kit_id`, and `borrower_id` for investigation.

---

## 16. Control plane analytics (no PII)

Usage logs record **that** something happened, not **what** was in an audit:

| Event type | When fired |
|------------|------------|
| `login` | Staff signs in |
| `audit_started` | Desk begins flow |
| `audit_completed` | Successful submit |
| `audit_blocked` | Checkout blocked (damaged/missing) |
| `report_viewed` | (available for UI hooks) |
| `export_requested` | (available for UI hooks) |

Supervisor dashboard calls `GET /analytics/usage?days=30` for counts — proves adoption without accessing FERPA-sensitive rows.

---

## 17. Multi-tenant provisioning

New university client:

```bash
PLATFORM_ADMIN_KEY=... pnpm provision:client \
  "Client Name" "https://their-data-plane.url" "admin@edu" "password" "Admin Name"
```

**Returns once:**

- Client record on control plane.
- IT admin user.
- **`dataPlaneJwtSecret`** — client IT puts this **only** on their data plane server.

AuditLens encrypts the secret on the control plane for signing DP tokens; audit data never passes through your cloud.

Each client runs:

- Their own Postgres (`DATA_DATABASE_URL`).
- Their own data plane container (`DATA_PLANE_CLIENT_ID` = slug).

---

## 18. API reference map

### Control plane (`http://localhost:4001`)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/health` | — | Health check |
| POST | `/auth/login` | — | Staff login |
| POST | `/auth/data-plane-token` | CP JWT | Exchange for DP JWT |
| GET | `/auth/me` | CP JWT | Current session |
| GET | `/users` | IT admin | List users |
| POST | `/users` | IT admin | Create user |
| PATCH | `/users/:id` | IT admin | Update user |
| GET | `/analytics/usage` | Supervisor+ | Usage stats |
| POST | `/analytics/events` | CP JWT | Log client event |
| POST | `/admin/provision-client` | Platform key | New tenant |
| GET | `/admin/clients` | Platform key | List tenants |
| POST | `/auth/institutional/oidc/callback` | — | SSO login |
| GET | `/auth/institutional/providers` | — | Auth methods info |

### Data plane (`http://localhost:4002`)

| Method | Path | Tier | Purpose |
|--------|------|------|---------|
| GET | `/health` | — | Health + client id |
| POST | `/audits` | All | Create check-out/in |
| GET | `/audits` | Supervisor+ | List audits |
| GET | `/audits/:id` | Supervisor+ | Audit detail |
| GET | `/audits/custody/:id` | Supervisor+ | Custody history |
| GET | `/borrowers/lookup/:id` | All | Patron scan |
| GET | `/borrowers` | Supervisor+ | List borrowers |
| POST | `/borrowers` | IT admin | Create borrower |
| GET | `/kits?barcode=` | All | Resolve checklist |
| GET | `/kits` | Supervisor+ | List kits |
| POST | `/kits` | IT admin | Create kit |
| GET | `/assets/lookup/:tag` | All | Resolve asset + checklist |
| GET | `/assets` | Supervisor+ | List assets |
| POST | `/assets` | Supervisor+ | Register asset |
| POST | `/assets/families` | Supervisor+ | New family + checklist |
| POST | `/assets/register-request` | All | Unknown scan queue |
| GET | `/assets/registrations/pending` | Supervisor+ | Pending queue |
| POST | `/assets/registrations/:id/approve` | Supervisor+ | Approve registration |
| GET | `/reservations` | Supervisor+ | List reservations |
| POST | `/reservations` | Supervisor+ | Create reservation |
| PATCH | `/reservations/:id` | Supervisor+ | Update/cancel |
| POST | `/reservations/sync` | Supervisor+ | External sync |
| GET | `/loans` | Supervisor+ | Active loans |
| GET | `/loans/overdue` | Supervisor+ | Overdue loans |
| POST | `/loans/:tag/extend` | Supervisor+ | Extend due date |
| GET | `/timeline/fleet` | Supervisor+ | Fleet overview |
| GET | `/timeline/asset/:tag` | Supervisor+ | Asset timeline |
| GET | `/timeline/user/:id` | Supervisor+ | Borrower timeline |
| GET | `/timeline/analytics/heatmap` | Supervisor+ | Charts data |
| GET | `/alerts` | Supervisor+ | Supervisor alerts |
| PATCH | `/alerts/:id/acknowledge` | Supervisor+ | Ack alert |
| PATCH | `/alerts/:id/resolve` | Supervisor+ | Resolve alert |
| GET | `/export/full` | IT admin | Full JSON export |
| POST | `/staff/validate` | All | Validate staff scan |
| GET | `/integrations` | Supervisor+ | Integration list |
| POST | `/integrations/alma/sync` | Supervisor+ | Alma sync |
| POST | `/integrations/csv/import` | Supervisor+ | CSV import |

---

## 19. Web application routes

| Route | Who | Function |
|-------|-----|----------|
| `/login` | All | Sign in; demo account shortcuts |
| `/` | All | Redirect by tier |
| `/desk` | All (assistants live here) | Barcode audit workflow |
| `/dashboard` | Supervisor, IT | Alerts + audit log + CP analytics |
| `/supervisor/inventory` | Supervisor, IT | Assets, registration, Alma sync |
| `/supervisor/reservations` | Supervisor, IT | Booking management |
| `/supervisor/timeline` | Supervisor, IT | Fleet, per-asset, per-user, charts, extend loan |
| `/admin` | IT admin | Users + full export |

---

## 20. How it all interconnects (master diagram)

```mermaid
flowchart TB
  subgraph auth [Authentication]
    Login[CP Login]
    DPToken[DP Token Exchange]
    Login --> DPToken
  end

  subgraph desk [Desk Flow]
    Staff[Scan Staff]
    Borrower[Scan Borrower / Institutional Lookup]
    Asset[Scan Asset Tag]
    Inspect[Component Checklist]
    Submit[POST Audit]
    Staff --> Borrower --> Asset --> Inspect --> Submit
  end

  subgraph outcomes [On Submit]
    AuditRow[audit_records + checked_components]
    Loan[active_loans + due_at]
    Custody[custody_chain]
    Alert[supervisor_alerts if issues]
    ResStatus[reservation status if matched]
    Submit --> AuditRow
    Submit --> Loan
    Submit --> Custody
    Submit --> Alert
    Submit --> ResStatus
  end

  subgraph supervisor [Supervisor Loop]
    Inv[Inventory / Register]
    Res[Reservations]
    Time[Timeline / Extend]
    Dash[Dashboard / Alerts]
    Inv --> Asset
    Res --> Submit
    Time --> Loan
    Dash --> Alert
  end

  DPToken --> desk
  DPToken --> supervisor
  Asset -.->|404| Inv
```

### One-paragraph summary

Staff authenticate against the **control plane**, receive a short-lived token for their institution’s **data plane**, and perform barcode-driven check-outs and check-ins against **registered unique assets** whose checklists come from shared **families**. Borrowers are resolved locally or from an **institutional directory**; **reservations** optionally precede checkout; **active loans** and **custody** track who has what until check-in; **supervisors** manage inventory, bookings, timelines, extensions, and **alerts** when equipment returns damaged or incomplete; **IT** manages users and exports—all while AuditLens’s cloud sees only **usage metadata**, not student audit content.

---

## Local development quick reference

| Command | Purpose |
|---------|---------|
| `./scripts/setup-and-run.sh` | First-time DB + seed |
| `./scripts/apply-enterprise.sh` | Enterprise migrations + seed only |
| `pnpm dev:apps` | Start CP + DP + web |
| `pnpm test:e2e` | 12 automated end-to-end tests |

| Service | URL |
|---------|-----|
| Web | http://localhost:3020 |
| Control plane | http://localhost:4001 |
| Data plane | http://localhost:4002 |

---

*This document reflects the full AuditLens build including enterprise features: institutional auth hooks, asset families, reservations, loans, timeline analytics, and split-plane multi-tenancy.*
