# VALIDATION

All `body`, `params`, and `query` inputs are validated with Zod before reaching controllers/services.

- **Phone:** Normalized by stripping non-digits; must match `/^[6-9]\d{9}$/` (or 10 digits per frontend compatibility `/^\d{10}$/` — using `/^\d{10}$/` to match `seedData.ts` & `AmsContext.tsx` while rejecting non-10-digit values).
- **Email:** Optional standard email format, max 160 chars.
- **Money / Price / Amount:** Finite positive number (`> 0`, max `1000000` configurable), rounded to 2 decimals / integer rupees.
- **Dates:** `DD/MM/YYYY` format validation; installation date for Active connection and payment date cannot be in the future (IST).
- **Enums:**
  - `UserRole`: `admin | technician | collector | customer`
  - `PlanType`: `internet | cable`
  - `ConnectionStatus`: `Pending Installation | Active | Suspended | Disconnected`
  - `BillStatus`: `Draft | Issued | Partially Paid | Paid | Void`
  - `PaymentMode`: `Cash | UPI | Bank Transfer | Other`
  - `ComplaintStatus`: `Open | Assigned | In Progress | Resolved | Closed`
  - `ComplaintPriority`: `Normal | Urgent`
- **Cross-field / Business validations:**
  - `UPI` or `Bank Transfer` payment requires non-empty `reference`.
  - `internet` plan requires `speedMbps > 0`.
  - Connection `planId` type must match connection `type`.
  - `Suspended`/`Disconnected` connection status, `Draft` bill adjustment, `Void` bill, `Extend due date`, `Reverse payment`, `Archive customer`, `Resolved` complaint, and `Reopen` complaint require non-empty `reason`/`note`.
