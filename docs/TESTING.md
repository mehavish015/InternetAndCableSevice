# TESTING

- **Framework:** Vitest + Supertest against real MongoDB 8.3 replica set (`rs0`) started ephemerally for test runs.
- **Priorities (per PRD & Architecture CI gates):**
  1. **Auth & Security:** Login, generic invalid-credentials error, 5-attempt lockout & admin unlock, 8h inactivity expiry, forced temp password change, deactivated user rejection, NoSQL operator injection rejection.
  2. **RBAC & Isolation:** Technician blocked (`403`) from Admin/billing/payment/other-tech tickets; Collector area scoping & blocked from reversals/voids/settings; Customer portal IDOR prevention.
  3. **Billing & Uniqueness:** Bulk draft generation idempotency (re-running creates 0 duplicates), plan price snapshot immutability, draft adjustments, issue all, void blocked when `paidAmount > 0`.
  4. **Payments & ACID Transactions:** FIFO allocation across multiple bills, partial payment, excess -> `creditBalance` -> applied to next bill, 2-min duplicate guard, reversal restoring bill & credit balances atomically, gap-free sequential receipts.
  5. **Complaints & Lifecycle:** Status transition validation, mandatory resolution note, reopen count increment, technician deactivation blocked with open tickets.
  6. **CSV Import & Reconciliation:** Partial-success import with row-level errors, duplicate deduplication, opening balance bills, dashboard/dues/Customer 360 sum reconciliation.
