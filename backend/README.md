# Amar Management System (AMS) — Backend

Production-oriented Node.js / Express / TypeScript / MongoDB modular monolith for **New Amar Cable and Internet Services**.

## Tech Stack
- Node.js + Express 4 + TypeScript
- MongoDB 8 (Mongoose + Replica-Set ACID Transactions)
- JWT Access & Refresh Sessions + bcryptjs + RBAC
- Zod Allowlist Validation + Helmet + Rate Limiting + NoSQL Injection Sanitization
- PDFKit (Receipts & Bills) + Multer (CSV Import)
- Vitest + Supertest

## Setup & Commands
1. Copy `.env.example` to `.env` and configure secrets and `MONGODB_URI` (replica set required for payment transactions).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Seed baseline data (matches `src/data/seedData.ts`):
   ```bash
   npm run seed
   ```
4. Run development server:
   ```bash
   npm run dev
   ```
5. Build & run production:
   ```bash
   npm run build
   npm start
   ```
6. Run tests:
   ```bash
   npm test
   ```

## Documentation
All architecture, API contracts, database schemas, security controls, and business rules live in [../docs/CONTEXT.md](../docs/CONTEXT.md).
