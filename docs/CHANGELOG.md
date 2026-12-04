# CHANGELOG

## [2026-12-04]
### Added
- Created `/docs` AI Context System (15 context files including `MEMORY.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`).
- Implemented complete TypeScript/Express/Mongoose modular-monolith backend under `/backend`.
- Added MongoDB replica-set ACID transactions for payment FIFO allocation and reversals.
- Added PDFKit receipt and bill PDF generation, CSV import/export, async job worker, and baseline seed script.
- Added 5 Vitest + Supertest integration test suites (18 tests) backed by real MongoDB 8.3 replica set.
- Added `/api` dev proxy in `vite.config.ts`.
- Separated React/Vite frontend into `/frontend`.
