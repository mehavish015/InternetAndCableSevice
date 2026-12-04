# DECISIONS

## DEC-001
- **Decision:** Implement the backend in TypeScript under `/backend` using Node.js, Express 4, Mongoose 8, Zod, bcryptjs, jsonwebtoken, PDFKit, Multer, and Vitest + Supertest.
- **Why:** Matches the PRD/Architecture MERN stack, aligns with the TypeScript frontend (`src/types/ams.ts`), provides compile-time contract safety, and avoids native C++ build issues on Windows (`bcryptjs`, `pdfkit`).
- **Alternatives considered:** Plain JavaScript (less type safety vs frontend interfaces), `argon2`/`puppeteer` (heavy native/browser dependencies).
- **Impact:** Clean `/backend` build (`tsc`) and fast test execution (`vitest`).
- **Date:** 2026-12-04

## DEC-002
- **Decision:** Single-operator modular monolith without `organizationId`/`tenantId`.
- **Why:** Explicitly required by PRD Section 8.2 (Out of Scope) and Architecture Section 7 ("Keep organizationId out of baseline").
- **Alternatives considered:** Multi-tenant schema from day one.
- **Impact:** Simpler queries, unique indexes, and counters.
- **Date:** 2026-12-04

## DEC-003
- **Decision:** Use MongoDB replica-set transactions for payment recording and payment reversal.
- **Why:** Architecture Section 3/5 and NFR-REL-02 require payment insert, FIFO bill balance updates, customer credit update, receipt counter increment, and audit entry to commit atomically.
- **Alternatives considered:** Non-transactional sequential writes (risk of partial balance corruption).
- **Impact:** Requires MongoDB replica set (`rs0`) in dev, test, and production.
- **Date:** 2026-12-04

## DEC-004
- **Decision:** Preserve exact frontend TypeScript data shapes (`src/types/ams.ts`) and baseline reconciliation logic (`src/context/AmsContext.tsx`) in API responses, while keeping `src/` frontend untouched unless proxy config is added.
- **Why:** Prompt Section 7/22 directs preserving frontend compatibility without unnecessary rewrites of working frontend code.
- **Alternatives considered:** Rewriting all frontend pages to async API calls.
- **Impact:** Zero regression risk on existing UI; backend is immediately ready for frontend wiring or direct API consumption.
- **Date:** 2026-12-04

## DEC-005
- **Decision:** Implement all P0 MVP modules plus P1 features already represented in the frontend (`collector` role, DEB channels, reminder logs, due date extension, PDF receipts/bills, monthly & area trend reports, cash handovers, service requests).
- **Why:** Frontend screens (`PaymentsPage`, `DuesPage`, `ReportsPage`, `Customer360Page`, `SettingsAuditPage`) already surface these capabilities.
- **Alternatives considered:** Strictly P0-only endpoints (would leave frontend tabs unsupported).
- **Impact:** Complete end-to-end backend coverage.
- **Date:** 2026-12-04

## DEC-006
- **Decision:** Use dual-token JWT auth: short-lived access JWT (15m-60m) + MongoDB-backed refresh session enforcing the PRD's 8-hour inactivity expiry (`lastActivityAt` sliding check).
- **Why:** Enables immediate server-side revocation on deactivation/password reset (FR-AUTH-05/06) and strict 8-hour inactivity expiry (FR-AUTH-03).
- **Alternatives considered:** Stateless long-lived JWT (cannot revoke immediately on password reset/deactivation).
- **Impact:** Fast stateless access check + authoritative session state on refresh/sensitive revocation.
- **Date:** 2026-12-04
