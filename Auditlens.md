# AuditLens
---
## Founding Moment:
i work at darmtouth's jones media center today Wed May 20th 2026 after working there for years already where we use predesigned sheet of papers to audit every item being checked out or checked in. I sat today and asked myself but this is messy, sometimes you need to scratch out things, something you don't record properly the info per item, sometimes items get sent out without scanning, sometimes the sheets filled out might get missing at our end, and i asked myself, but why don't we have a simple app to work for this. alma is very powerfiul andf i see we have barcode scaners already whichscans each borrowers, ours, and the items' id/code. why not build a software on top ofthis for true honest persistent auditing?

---

### Product Requirements Document (PRD)
**Project Title:** AuditLens – Multi-Tenant Media Kit Audit Trail Application
**Author:** Media Assistant Team
**Target Audience:** Media Center Management, IT Departments & Future Clients
**Status:** Proposed

---

### 1. Executive Summary

Our media center currently bridges a critical gap between Alma’s high-level system checkout and the physical reality of our kit bags using paper forms. This process is vulnerable to loss, illegibility, and human error. We propose **AuditLens**, a full-stack web application that completely digitizes this paper trail with a 3-second, hands-free scan flow.

However, AuditLens is designed not just as an internal tool, but as a multi-tenant SaaS product. To solve the fundamental privacy concern of storing sensitive borrower data, the architecture is split into two planes:

1.  **Your Control Plane (Cloud SaaS):** We own this. It manages client accounts, subscriptions, and user tiers. We see *that* a client is active, but not *what* they are doing.
2.  **The Client's Data Plane (On-Premise or Private VPS):** The client owns this. It houses their live inventory database with all borrower, kit, and audit data. They grant us zero access, deploying it inside their own university firewall or on a VPS managed exclusively by their IT department.

This document outlines a product that solves our immediate operational problems while creating a secure, scalable, and private platform for any media center.

---

### 2. The Problem vs. The Solution

| Current Paper Process | Proposed Digital Audit App (AuditLens) |
| :--- | :--- |
| **Vulnerable to Loss:** Paper sheets can be misplaced, leaving zero record of kit condition. | **Indestructible, Private Storage:** Records are instantly saved to the client’s own secure database. We can never see or lose this data. |
| **Slower Desk Throughput:** Manual writing of names, dates, and items. | **3-Second Scan Flow:** Staff ID, Patron ID, and Equipment barcodes are flashed under existing barcode scanners like Honeywell in seconds. |
| **Static Checklists:** Generic paperwork fails for specialized kits. | **Dynamic, Client-Managed Checklists:** Scanning a kit pulls its exact accessory list from the client's private database, managed entirely by their staff. |
| **Incomplete Audits:** Staff can skip fields or forget signatures under pressure. | **Enforced Validation:** The app prevents submission until all IDs are scanned and checks are ticked. |
| **Vendor Lock-in & Privacy Risk:** A single-tenant tool means the vendor has access to sensitive student borrowing records. | **Zero-Trust Data Plane:** We build and host the application logic, but the client holds the physical database keys. Their data stays on their servers. |

---

### 3. User Workflow & System Flow

The in-app experience remains a "hands-free" keyboard flow using a the barcode scanner. The critical architectural difference is *where* each action goes.

**The Desk Experience:**

1.  **Authenticate & Route:** The Media Assistant opens the app. The frontend authenticates the user against our **Control Plane** to verify their subscription tier and route their session to the client’s unique **Data Plane** URL.
2.  **Identify Staff:** The assistant scans their staff ID. The request is sent directly to the client’s database to log the transaction.
3.  **Identify Borrower:** The student’s university ID is scanned, querying the client's database to fetch their account record.
4.  **Identify Asset:** The kit barcode is scanned. The app queries the client's equipment blueprint table to dynamically render the correct checklist.
5.  **Inspect & Verify:** The assistant confirms items, ticks boxes, and submits. All audit data is written in a single, secure transaction directly to the client-owned Data Plane.

**Data Flow Diagram:**

```
+-----------------------------------------------------------------+
|                       USER'S WEB BROWSER                        |
|   (Loads the Next.js App, provides the scanner-driven UI)       |
+-----------------------------------------------------------------+
           |                                       |
          Authenticates User                      Reads/Writes Audit Data
           v                                       v
+-----------------------+                 +-----------------------+
|   YOUR CONTROL PLANE  |                 |  CLIENT'S DATA PLANE  |
|     (Your Cloud)      |                 | (Their On-Premise Server
|                       |                 |     or Private VPS)   |
| - Client Accounts     |                 |                       |
| - User Tiers (3)      |                 | - Borrower Profiles   |
| - Subscription Status |                 | - Equipment Blueprints|
| - Usage Analytics     |                 | - Live Audit Records  |
|   (e.g., "Active now")|                 |   (YOU HAVE NO ACCESS)|
+-----------------------+                 +-----------------------+
```

### 4. Technical Architecture & Multi-Tenant Data Model

The application is split into two distinct, non-negotiable layers to guarantee client data sovereignty.

#### 4.1. Control Plane: Your SaaS Database (Owned & Managed by You)
This database powers the business. It stores data about your clients and their platform users.

-   **Clients Table:** `client_id`, `client_name`, `subscription_status`, `data_plane_endpoint` (the URL to their private server).
-   **Users Table:** `user_id`, `client_id` (FK), `user_tier` (one of three: `supervisor`, `it_admin`, `assistant`), `login_credentials`.
-   **Usage Logs Table:** `log_id`, `client_id`, `timestamp`, `event_type` (e.g., "Login", "Audit_Started"). Note: This records the action, not the data.

#### 4.2. Data Plane: Client Database (Managed by Client's IT)
This is a pre-built PostgreSQL schema, delivered empty to each client. They deploy it on their own infrastructure. Their IT admin has full control; we have zero.

**Client Schema Structure:**
```sql
+------------------+         +--------------------------+
|       Kits       |         |       AuditRecords       |
+------------------+         +--------------------------+
| PK | kit_id      | <----+  | PK | record_id           |
|    | kit_name    |      |  |    | timestamp           |
|    | components  |      |  |    | staff_id            |
+------------------+      |  |    | borrower_id         |
                          +--- | FK | kit_id              |
                               +--------------------------+
                                            |
                                            v
                             +--------------------------+
                             |     CheckedComponents    |
                             +--------------------------+
                             | PK | component_id        |
                             | FK | record_id           |
                             |    | component_name      |
                             |    | is_present (Boolean)|
                             +--------------------------+
```

#### 4.3. Deployment Models for Client's Data Plane
A client will choose one deployment method during onboarding:
1.  **On-Premise (Standard):** The client's university IT downloads the database and a Dockerized backend API container to run on their own secure servers behind their firewall.
2.  **Managed VPS (For Clients Without On-Premise Capability):** Our subscription includes procuring a dedicated, single-tenant VPS instance from a cloud provider. Crucially, the root credentials for this VPS are handed to the client's IT admin immediately. They manage it; we only ensure it's provisioned.

### 5. User Tiers & Permissions

Each client can create three distinct user tiers within their instance, managed from our Control Plane:

| Tier | Control Plane Access | Client Data Plane Access |
| :--- | :--- | :--- |
| **1. Supervisors** | Can view usage analytics for their client account. | Full read access to all audit logs and reports for accountability. |
| **2. IT Admins** | Can manage user accounts for their client and view billing. | Full database admin rights. Manages server/backups. Can export all data. |
| **3. Assistants** | None. Authenticates to launch the audit app. | Write access to create new audit records. No access to historical logs or reports. |

### 6. Success Metrics & Security Posture

-   **Zero Data Access:** The system’s primary success metric is technical proof that we cannot access any client's Borrower, Kit, or Audit tables.
-   **Accountability:** Every client-side audit log contains verifiable staff and borrower ID stamps.
-   **Operational Speed:** The UI reduces manual kit inspection time by 50-60%.
-   **Business Model Success:** A single code base can be deployed for multiple clients, each on their own data plane, as measured by a single-digit number of minutes to provision a new tenant.

## Important Notes



We should be able to differentiate between a "Check-Out Audit" and a "Check-In Audit" to create a complete chain of custody. If a camera comes back broken, the system needs to easily query the exact checkout and check-in records to see who signed off on it last.

We also will need to explicitly define how the Control Plane securely passes the session token to the client's isolated Data Plane without us retaining access.

What happens when an item is present but broken (e.g., a shattered camera lens)? In our proposed schema, the CheckedComponents table relies on a binary state: is_present (Boolean). Maybe changing this to an enum or string representing a status (e.g., Intact, Missing, Damaged). We will also need a workflow for what the UI does when a flag is raised. Does it block the checkout? Does it send an instant alert to the Supervisor tier?

