# SECURITY

- **Password Hashing:** `bcryptjs` with cost factor 12 (minimum 8 characters enforced on password creation/change).
- **JWT & Sessions:** HMAC-SHA256 signed access JWT (`JWT_ACCESS_SECRET`) + opaque random refresh token stored as SHA-256 hash in `refresh_sessions`. User `active` status and `tokenVersion` checked on auth so password reset/deactivation invalidates sessions immediately.
- **RBAC & Object-Level Authorization:** Middleware verifies role per route (`requireRole(...)`), and services enforce ownership/area/assignment scoping (`assignedTechId === req.user.id`, `areaName in req.user.assignedAreas`, `customerId === req.user.customerId`).
- **NoSQL Injection Defense:** Strict Zod schema validation with `.strict()` or explicit allowlisted fields + recursive request sanitizer stripping keys starting with `$` or containing `.` from `req.body`, `req.query`, `req.params`.
- **Rate Limiting:** `express-rate-limit` on `/api/v1/auth/login` (strict per-IP) and general API rate limiter; returns HTTP `429` with standard error envelope.
- **Headers & CORS:** `helmet()` enabled; strict CORS allowlist from `CORS_ORIGINS` env var.
- **Secrets & Redaction:** Never hardcode secrets; never return `passwordHash`, `tokenHash`, stack traces, or DB connection strings in responses or logs.
- **File Uploads:** Multer memory storage for CSV imports only; max file size 5 MB; validates `.csv` extension/MIME and UTF-8 encoding.
- **Audit Logging:** Access denied (`403`) attempts and lockouts are logged to `audit_entries` and structured operational logs.
