# API_CONTRACT

Base URL: `/api/v1`
Standard success envelope: `{ "success": true, "data": ..., "meta"?: ... }`
Standard error envelope: `{ "success": false, "message": "...", "code": "...", "errors"?: [...] }`

## Health
- `GET /api/v1/health` — Public. Returns DB status, uptime, timestamp.

## Auth (`/api/v1/auth`)
- `POST /api/v1/auth/login` — Public (rate-limited). Body: `{ identifier, password }`. Returns `{ accessToken, refreshToken, expiresAt, user }`.
- `POST /api/v1/auth/refresh` — Public. Body: `{ refreshToken }`. Rotates refresh token; enforces 8h inactivity timeout.
- `POST /api/v1/auth/logout` — Authenticated. Revokes current refresh session.
- `GET /api/v1/auth/me` — Authenticated. Returns sanitized current user profile.
- `POST /api/v1/auth/change-password` — Authenticated. Body: `{ currentPassword?, newPassword }` (`currentPassword` optional only when `mustChangePassword` is true).

## Staff (`/api/v1/staff`) — Admin only (except technician list for assignment)
- `GET /api/v1/staff` — Admin. Query: `role?, active?`.
- `POST /api/v1/staff` — Admin. Body: `{ name, role, phone, email }`. Returns `{ user, tempPassword }`.
- `POST /api/v1/staff/:id/reset-password` — Admin. Returns `{ tempPassword }`.
- `PATCH /api/v1/staff/:id/toggle-active` — Admin. Blocks self-deactivation and technician with open complaints.
- `POST /api/v1/staff/:id/unlock` — Admin. Clears lockout counters.

## Areas (`/api/v1/areas`)
- `GET /api/v1/areas` — Admin, Collector (scoped to assigned areas). Returns areas + live aggregates.
- `POST /api/v1/areas` — Admin. Body: `{ name }`.
- `PATCH /api/v1/areas/:id` — Admin. Body: `{ name }`. Cascades `areaName` rename.
- `DELETE /api/v1/areas/:id` — Admin. Blocked (409) if any customer references the area.

## Plans & DEB Channels (`/api/v1/plans`)
- `GET /api/v1/plans` — Admin, Collector, Customer (own). Query: `type?, active?`.
- `POST /api/v1/plans` — Admin. Body: `{ type, name, speedMbps?, price, info? }`.
- `PATCH /api/v1/plans/:id/price` — Admin. Body: `{ price }`. Records `priceHistory`.
- `PATCH /api/v1/plans/:id/toggle-active` — Admin.
- `GET /api/v1/plans/deb-channels` — Admin. Returns available DEB add-on channels.

## Customers & Connections (`/api/v1/customers`)
- `GET /api/v1/customers` — Admin, Collector (assigned areas only). Query: `search?, area?, planId?, connectionStatus?, paymentStatus?, includeArchived?, page?, limit?`.
- `GET /api/v1/customers/:id` — Admin, Collector (area-scoped). Returns Customer 360: `{ customer, outstanding, bills, payments, complaints }`.
- `POST /api/v1/customers` — Admin. Body: `{ name, phone, altPhone?, email?, areaName, address, internetPlanId?, cablePlanId?, notes?, confirmDuplicatePhone? }`.
- `PATCH /api/v1/customers/:id` — Admin. Body: `{ name, phone, areaName, address, email?, version? }`. Enforces optimistic concurrency (`409` on stale version).
- `POST /api/v1/customers/:id/archive` — Admin. Body: `{ reason, confirmWithDues? }`. Blocks if dues > 0 unless `confirmWithDues: true`.
- `POST /api/v1/customers/:id/restore` — Admin.
- `POST /api/v1/customers/:id/notes` — Admin. Body: `{ text }`.
- `POST /api/v1/customers/:id/connections` — Admin. Body: `{ type, planId, deviceId?, installedAt?, serviceAddress?, status? }`.
- `PATCH /api/v1/customers/:id/connections/:connId/status` — Admin (or Technician only Pending->Active). Body: `{ status, reason? }`.
- `PATCH /api/v1/customers/:id/connections/:connId/plan` — Admin. Body: `{ planId }`. Records plan change for next cycle.
- `PATCH /api/v1/customers/:id/connections/:connId/deb-channels` — Admin. Body: `{ channelIds }`.

## Billing (`/api/v1/bills`)
- `GET /api/v1/bills` — Admin, Collector (area-scoped), Customer (own). Query: `cycle?, status?, customerId?, page?, limit?`.
- `GET /api/v1/bills/:id` — Admin, Collector (area), Customer (own).
- `GET /api/v1/bills/:id/pdf` — Admin, Customer (own). Streams PDF bill.
- `POST /api/v1/bills/generate` — Admin. Body: `{ cycle, dueDay?, async? }`. Idempotent; supports sync or async job (`202` with `jobId`).
- `PATCH /api/v1/bills/:id/adjust` — Admin. Draft only. Body: `{ deltaAmount, reason }`.
- `POST /api/v1/bills/issue-all` — Admin. Body: `{ cycle }`.
- `POST /api/v1/bills/:id/void` — Admin. Body: `{ reason }`. Blocked if `paidAmount > 0`.
- `PATCH /api/v1/bills/:id/extend-due` — Admin. Body: `{ newDueDate, reason }`.

## Payments & Handovers (`/api/v1/payments`)
- `GET /api/v1/payments` — Admin, Collector (own), Customer (own). Query: `date?, mode?, collectedBy?, customerId?, page?, limit?`.
- `GET /api/v1/payments/daily-summary` — Admin, Collector (own). Query: `date`.
- `GET /api/v1/payments/:id/receipt-pdf` — Admin, Collector (own), Customer (own). Streams PDF receipt (shows REVERSED watermark if reversed).
- `POST /api/v1/payments` — Admin, Collector. Header/Body: `idempotencyKey?`. Body: `{ customerId, amount, mode, reference?, collectedBy?, paymentDate?, note?, confirmDuplicate? }`. Atomic MongoDB transaction.
- `POST /api/v1/payments/:id/reverse` — Admin only. Body: `{ reason }`. Atomic MongoDB transaction restoring bill & credit balances.
- `GET /api/v1/payments/handovers` — Admin, Collector (own).
- `POST /api/v1/payments/handovers` — Collector/Admin. Body: `{ date, handedOverCash, note? }`.
- `POST /api/v1/payments/handovers/:id/confirm` — Admin. Body: `{ varianceReason? }`. Locks handover.

## Dues & Reminders (`/api/v1/dues`, `/api/v1/reminders`)
- `GET /api/v1/dues` — Admin, Collector (area-scoped). Query: `area?, bucket? (0-10|11-30|31-60|60+), sort? (amount|age), page?, limit?`.
- `GET /api/v1/dues/export` — Admin, Collector (area-scoped). Streams CSV.
- `GET /api/v1/reminders` — Admin. Returns reminder logs.
- `POST /api/v1/reminders/send` — Admin. Body: `{ customerIds, template, channel? }`.

## Complaints & Service Requests (`/api/v1/complaints`, `/api/v1/service-requests`)
- `GET /api/v1/complaints` — Admin (all), Technician (assigned only), Customer (own only). Query: `status?, techId?, area?, category?, priority?, from?, to?, page?, limit?`.
- `POST /api/v1/complaints` — Admin, Customer (own). Body: `{ customerId?, category, title, description, priority?, channel?, assignedTechId? }`.
- `PATCH /api/v1/complaints/:id/assign` — Admin. Body: `{ techId }`. Rejects inactive tech.
- `PATCH /api/v1/complaints/:id/status` — Admin, Technician (own assigned), Customer (confirm/reopen own). Body: `{ status, note? }`.
- `GET /api/v1/service-requests` — Admin, Customer (own).
- `POST /api/v1/service-requests` — Admin, Customer (own).
- `PATCH /api/v1/service-requests/:id` — Admin. Body: `{ status, reason? }`.

## Reports, Settings, Audit, Imports, Jobs
- `GET /api/v1/reports/dashboard` — Admin. Returns `dashboardMetrics` & `areaAggregates`.
- `GET /api/v1/reports/monthly` — Admin. Query: `month?`. Returns billed vs collected by area & mode.
- `GET /api/v1/reports/monthly/export` — Admin. Streams CSV.
- `GET /api/v1/reports/trends` — Admin. Returns 12-month revenue, aging, churn, complaint breakdown.
- `GET /api/v1/settings` — Admin.
- `PATCH /api/v1/settings` — Admin. Body: partial `BusinessSettings`.
- `GET /api/v1/audit` — Admin. Query: `user?, entityType?, action?, from?, to?, search?, page?, limit?`.
- `GET /api/v1/audit/export` — Admin. Streams CSV.
- `GET /api/v1/imports/template` — Admin. Downloads CSV template.
- `POST /api/v1/imports/customers` — Admin. Multipart CSV upload (`file`) or JSON rows. Validates & imports valid rows; returns `{ batchId, imported, skipped, errors }`.
- `GET /api/v1/imports/export-all` — Admin. Full CSV/JSON bundle export.
- `GET /api/v1/jobs/:id` — Admin. Check background job status/progress.
