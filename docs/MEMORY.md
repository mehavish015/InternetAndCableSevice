# PROJECT MEMORY

## Current State
- **Current backend status:** Complete, built (`dist/`), and verified with 18/18 integration tests against MongoDB 8.3 replica set (`rs0`).
- **Current module:** All P0 MVP + frontend-exposed P1 modules implemented.
- **Current implementation phase:** Production-ready baseline complete; Phase 3 external gateway/OTP adapters deferred per PRD.

## Completed
- `/docs` AI Context System (`CONTEXT.md`, `MEMORY.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`).
- `/backend` modular monolith:
  - Config, Mongoose replica-set connection, structured redacting logger, Helmet/CORS/rate-limit/NoSQL sanitizer, centralized error handler.
  - Auth & RBAC (`authRoutes`, `staffRoutes`, `auditService`, 5-attempt lockout, 8h inactivity refresh sessions, forced temp password change, customer portal credentials).
  - Areas, Plans & DEB Channels, Customers & Connections (optimistic concurrency, duplicate-phone confirmation, archive dues guard, connection lifecycle & plan-change history).
  - Billing & Dues (idempotent bulk generation, draft adjustments, issue-all, void guard, due extensions, aging buckets, CSV export, PDFKit bill/receipt PDFs).
  - Payments & Cash Handovers (MongoDB ACID transactions for FIFO allocation & reversals, 2-min duplicate guard, idempotency keys, gap-free sequential receipts, daily summary).
  - Complaints & Service Requests (status state machine, technician assignment/scoping, SLA flags, reopen count, repeat flag, enquiry conversion).
  - Reminders, Reports & Dashboard, Settings & Audit, CSV Import/Export, Async Job Worker (`jobs/workerRunner.ts`), and Baseline Seed (`scripts/seed.ts`).
- Vite `/api` proxy added to `vite.config.ts`.

## In Progress
- None.

## Important Decisions
- `DEC-001` through `DEC-006` recorded in `/docs/DECISIONS.md`.

## Important Constraints
- Never hard-delete financial records (`bills`, `payments`) or `audit_entries`.
- MongoDB replica-set (`rs0`) required for payment/reversal ACID transactions.
- Tests must run with network/port binding permitted (`BypassSandbox: true` in sandboxed environments) to connect to local `mongod`.

## Known Issues
- None.

## Next Actions
- Wire `src/context/AmsContext.tsx` to `/api/v1/*` if replacing `localStorage` demo mode with live API calls.
- Configure production `.env` from `backend/.env.example` and managed MongoDB replica set URI before deployment.

## Important Files
- `backend/src/app.ts`: Express application & `/api/v1` router mounting.
- `backend/src/server.ts`: HTTP server + in-process async worker lifecycle.
- `backend/src/scripts/seed.ts`: Idempotent baseline database seeder.
- `backend/tests/helpers/globalSetup.ts`: Ephemeral MongoDB 8.3 replica-set test harness.
