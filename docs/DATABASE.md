# DATABASE

MongoDB collections for single-operator AMS (no `organizationId`/`tenantId` in baseline).

## Collections & Schemas

1. **`users`** (`StaffUser` + Phase 2 `customer` portal link)
   - Fields: `id` (unique, e.g. `USR-001`), `name`, `role` (`admin|technician|collector|customer`), `roleLabel`, `phone` (unique), `email` (sparse unique), `passwordHash`, `active` (bool), `mustChangePassword` (bool), `failedAttempts` (int), `lockedUntil` (Date|null), `assignedAreas` (`string[]` for collectors), `customerId` (for `customer` role), `createdAt`, `updatedAt`.
   - Indexes: `{ id: 1 }` unique, `{ phone: 1 }` unique, `{ email: 1 }` sparse unique, `{ role: 1, active: 1 }`.

2. **`refresh_sessions`**
   - Fields: `tokenId` (unique), `userId`, `tokenHash`, `expiresAt` (8h sliding inactivity), `revokedAt`, `userAgent`, `ip`, `createdAt`, `lastActivityAt`.
   - Indexes: `{ tokenId: 1 }` unique, `{ userId: 1 }`, `{ expiresAt: 1 }` TTL.

3. **`counters`**
   - Fields: `_id` (`customer|bill|receipt|complaint|payment|audit|import`), `seq` (number). Atomic `$inc` updates.

4. **`areas`**
   - Fields: `id` (unique `AREA-01`), `name` (unique case-insensitive), `baselineCustomers`, `baselineInternetLines`, `baselineCableLines`, `baselineBilled`, `baselineCollected`, `baselinePending`, `createdAt`, `updatedAt`.

5. **`plans`**
   - Fields: `id` (unique), `name`, `type` (`internet|cable`), `speedMbps`, `speedLabel`, `info`, `price`, `active`, `priceHistory: [{ oldPrice, newPrice, changedAt, changedBy }]`.
   - Indexes: `{ type: 1, name: 1 }` unique (case-insensitive via normalized `nameLower` + `type`).

6. **`deb_channels`**
   - Fields: `id` (unique), `name`, `category`, `price`.

7. **`customers`**
   - Fields: `id` (unique `CUS-000xxx`), `name`, `phone`, `altPhone`, `email`, `areaId`, `areaName`, `address`, `status` (`Active|Suspended|Archived`), `archivedReason`, `creditBalance` (number >= 0), `version` (int, optimistic lock `__v` / `version`), `connections: [ConnectionSchema]`, `notes: [CustomerNoteSchema]`, `createdAt`.
   - Indexes: `{ id: 1 }` unique, `{ phone: 1 }`, `{ name: 1 }`, `{ areaName: 1, status: 1 }`, `{ 'connections.status': 1 }`.

8. **`bills`**
   - Fields: `id` (unique `INV-2026-xxxx`), `customerId`, `customerName`, `areaName`, `cycle`, `issueDate`, `dueDate`, `dueDateObj` (Date for sorting/aging), `servicesSummary`, `breakdown: [{ label, amount, connectionId?, isAdjustment?, reason? }]`, `planAmount`, `carriedForward`, `paidAmount`, `status` (`Draft|Issued|Partially Paid|Paid|Void`), `daysPastDue`, `voidReason`, `dueExtensionReason`, `idempotencyKey`.
   - Indexes: `{ id: 1 }` unique, `{ customerId: 1, cycle: 1 }` unique partial (`status != 'Void'`), `{ customerId: 1, status: 1, dueDateObj: 1 }`, `{ cycle: 1, status: 1 }`, `{ areaName: 1, status: 1 }`.

9. **`payments`**
   - Fields: `id` (unique `PAY-xxxxxx`), `receiptNo` (unique `RCP-YYYY-xxxxxx`), `customerId`, `customerName`, `areaName`, `amount`, `mode` (`Cash|UPI|Bank Transfer|Other`), `reference`, `collectedBy`, `collectedByUserId`, `paymentDate`, `createdAtMs`, `note`, `allocations: [{ billId, cycle, allocatedAmount }]`, `creditAdded`, `reversed`, `reversalReason`, `reversedAt`, `reversedBy`, `idempotencyKey`.
   - Indexes: `{ id: 1 }` unique, `{ receiptNo: 1 }` unique, `{ idempotencyKey: 1 }` sparse unique, `{ customerId: 1, createdAtMs: -1 }`, `{ paymentDate: 1, reversed: 1 }`, `{ collectedBy: 1, paymentDate: 1 }`.

10. **`complaints`**
    - Fields: `id` (unique `CMP-xxxxxx`), `customerId`, `customerName`, `customerPhone`, `customerAddress`, `areaName`, `category`, `title`, `description`, `channel`, `priority` (`Normal|Urgent`), `slaOverdue`, `assignedTechId`, `assignedTechName`, `status` (`Open|Assigned|In Progress|Resolved|Closed`), `loggedAt`, `loggedAtDate` (Date), `meta`, `resolutionNote`, `rating`, `reopenCount`, `history: [{ action, user, at, note? }]`.
    - Indexes: `{ id: 1 }` unique, `{ assignedTechId: 1, status: 1 }`, `{ status: 1, areaName: 1 }`, `{ customerId: 1, category: 1 }`.

11. **`service_requests`** (P1)
    - Fields: `id`, `customerId`, `type` (`new_connection|plan_change|disconnection|shifting`), `details`, `status` (`New|In Review|Approved|Rejected|Completed`), `reason`, `createdBy`, `decidedBy`.

12. **`cash_handovers`** (P1)
    - Fields: `id`, `collectorId`, `collectorName`, `date`, `recordedCash`, `handedOverCash`, `variance`, `varianceReason`, `status` (`Submitted|Confirmed`), `confirmedBy`, `confirmedAt`.

13. **`reminder_logs`** (P1, append-only)
    - Fields: `id`, `customerId`, `customerName`, `phone`, `amount`, `template`, `channel`, `status` (`Sent|Failed`), `sentBy`, `sentAt`, `messagePreview`.

14. **`audit_entries`** (Append-only)
    - Fields: `id`, `timestamp`, `createdAt` (Date), `user`, `userId`, `userRole`, `action`, `entityType`, `entityId`, `summary`, `reason`, `changes` (optional old/new map).
    - Indexes: `{ createdAt: -1 }`, `{ entityType: 1, entityId: 1 }`, `{ user: 1 }`.

15. **`settings`** (Singleton `_id: 'default'`)
    - Fields matching `BusinessSettings` in `src/types/ams.ts`.

16. **`import_batches`**
    - Fields: `id`, `fileName`, `uploadedBy`, `totalRows`, `importedCount`, `skippedCount`, `errors: [{ row, reason, phone?, name? }]`, `status`, `createdAt`.

17. **`jobs`** (Async queue)
    - Fields: `id`, `type` (`BILL_GENERATION|CSV_IMPORT|PDF_GENERATION|REMINDER_BATCH`), `payload`, `status` (`pending|processing|completed|failed|dead_letter`), `attempts`, `maxAttempts`, `nextRunAt`, `lockedUntil`, `progress`, `result`, `errorSummary`.
    - Indexes: `{ status: 1, nextRunAt: 1 }`.

## Soft Deletion & Audit
- Financial records (`bills`, `payments`), `audit_entries`, `reminder_logs`, and `users` are never hard-deleted.
- Customers use `status: 'Archived'` with `archivedReason`.
- Plans/Staff use `active: false`.
