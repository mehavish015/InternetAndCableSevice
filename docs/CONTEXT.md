# CONTEXT

- **Project name:** New Amar Cable and Internet Services — Amar Management System (AMS)
- **Project purpose:** Single-operator web operations platform replacing paper registers and spreadsheets for customer/connection management, monthly consolidated billing, cash/UPI payment recording with FIFO allocation and receipts, dues tracking, field complaint resolution, and operational reporting.
- **Target users:**
  - **Admin / Owner** (`admin`): Full business access, billing, reversals, settings, staff, imports, reports, audit log.
  - **Field Technician** (`technician`): Mobile-first view of own assigned complaints with customer contact/address and status updates (no billing/payment access).
  - **Collection Agent** (`collector`, P1 already modeled in frontend): Assigned area dues, payment recording, daily collection summary (cannot reverse payments or void bills).
  - **Customer** (`customer`, Phase 2): Self-service portal for own dues, bills, receipts, and complaints.
- **Core modules:** Auth & Access, Staff & Audit, Customers & Areas, Plans & Connections, Billing & Dues, Payments & Receipts, Complaints & Service Requests, Reminders & Notifications, Reports & Dashboard, Data Import & Settings, Async Jobs.
- **Technology stack:** TypeScript, Node.js 26, Express 4, MongoDB 8 (Mongoose + replica-set ACID transactions), JWT (access + refresh session), bcryptjs, Zod, Helmet, PDFKit, Multer, Vitest + Supertest. Frontend: React 19 + Vite 8 + Tailwind CSS 4.
- **Backend architecture:** Modular monolith under `/backend` with `Route -> Middleware (Auth/RBAC/Validate) -> Controller -> Service -> Repository -> MongoDB`. Background jobs via MongoDB `jobs` collection + worker loop.
- **Database:** MongoDB (single-operator database, replica-set required for payment allocation transactions).
- **Authentication strategy:** JWT short-lived access token + 8h inactivity-expiring refresh session stored in MongoDB; bcryptjs salted password hashes; 5-attempt / 15-min lockout; forced password change on temporary passwords.
- **Authorization strategy:** Server-side deny-by-default RBAC + object/area/assignment scoping. Never trust client-supplied `userId`, `role`, or `area` filters.
- **Important integrations:** Local PDF generation (PDFKit); pluggable reminder adapter (WhatsApp/SMS/email intent + log; never blocks billing/payments); Phase 3 payment gateway & OTP deferred.
- **Current implementation status:** PRD, Architecture PDF, and AI Studio React frontend complete; `/docs` context initialized; `/backend` implementation starting.
- **Current development phase:** Phase 1 (MVP P0) + frontend-exposed P1 capabilities.
- **Important constraints:** Single-operator (no `tenantId` / multi-tenancy in MVP); INR currency; DD/MM/YYYY dates and IST timezone; no hard deletes of financial or audit records; 360px mobile support for field roles.
