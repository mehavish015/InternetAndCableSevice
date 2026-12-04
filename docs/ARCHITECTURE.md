# ARCHITECTURE

Derived from `public/assets/aistudio/AMS_System_Architecture_3591b966.pdf`.

## Topology
- **Client:** Single React SPA (`src/`) with role-based views (Admin, Technician, Collector, Customer). Communicates only with Express REST API (`/api/v1/*`) via Vite proxy in dev or HTTPS reverse proxy in prod.
- **Backend:** Single Node.js + Express TypeScript **Modular Monolith** (`/backend`).
- **Database:** Single managed MongoDB replica-set instance (only accessed by the backend server).
- **Async Worker:** MongoDB-backed `jobs` collection with atomic job claiming, exponential backoff + jitter, and dead-letter status for bulk bill generation, CSV imports, PDF generation, and reminder dispatch. Runs as an in-process worker loop or standalone worker entrypoint (`worker.ts`).

## Request Flow
```text
React Client
   ↓ HTTPS / REST (/api/v1/...)
Express Edge Middleware (Helmet, CORS, Rate Limiter, Request ID, JSON Sanitizer)
   ↓
Auth & RBAC Middleware (JWT verify -> Resolve active User -> Role check -> Data Scope)
   ↓
Validation Middleware (Zod allowlist schema)
   ↓
Controller (HTTP parsing & response envelope)
   ↓
Service (Business rules, ACID transactions, audit & domain events)
   ↓
Repository (Mongoose queries, indexes, optimistic concurrency)
   ↓
MongoDB (Replica set)
```

## Internal Module Boundaries
1. **Auth & Access (`auth`)**: Login, refresh rotation, logout, password change, lockout, JWT/session validation.
2. **Staff & Audit (`staff`, `audit`)**: Staff CRUD/reset/deactivate/unlock, append-only `audit_entries`.
3. **Customers & Areas (`customers`, `areas`)**: Customer CRUD/archive/restore, Customer 360, notes, connections lifecycle, DEB channels, Area master.
4. **Plans (`plans`)**: Internet/Cable plan catalogue, price history, active/inactive rules.
5. **Billing & Dues (`billing`, `dues`)**: Bulk draft generation (idempotent), draft adjustments, issue all, void, due date extension, aging buckets.
6. **Payments & Receipts (`payments`)**: Transactional payment save + FIFO allocation + credit balance + receipt counter, duplicate guard, reversal, daily summary, PDF receipts, cash handovers.
7. **Complaints & Requests (`complaints`, `serviceRequests`)**: Ticket creation, tech assignment, status workflow, SLA overdue flag, tech-scoped workspace, service requests.
8. **Reminders & Jobs (`reminders`, `jobs`)**: Reminder template resolution, reminder log, async job queue/worker.
9. **Reports & Settings & Imports (`reports`, `settings`, `imports`)**: Dashboard KPIs, monthly/area/churn reports, CSV import/export, business settings.
