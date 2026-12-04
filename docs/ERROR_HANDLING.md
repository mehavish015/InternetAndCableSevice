# ERROR_HANDLING

All errors pass through centralized `errorHandler` middleware and return:

```json
{
  "success": false,
  "message": "Human-readable error message",
  "code": "MACHINE_READABLE_CODE",
  "errors": [
    { "field": "phone", "message": "Must be a valid 10-digit Indian mobile number" }
  ],
  "requestId": "req_..."
}
```

## Standard Error Codes & Statuses
- `VALIDATION_ERROR` (`400` / `422`)
- `UNAUTHORIZED` (`401`) — missing/invalid/expired JWT or session
- `ACCOUNT_LOCKED` (`423` or `401`)
- `PASSWORD_CHANGE_REQUIRED` (`403`)
- `FORBIDDEN` (`403`) — insufficient role or scope
- `NOT_FOUND` (`404`)
- `CONFLICT` (`409`) — duplicate entity, invalid state transition, optimistic lock mismatch ("record changed, reload")
- `DUPLICATE_WARNING` (`409`) — requires explicit confirmation (`confirmDuplicate` / `confirmDuplicatePhone` / `confirmWithDues`)
- `RATE_LIMITED` (`429`)
- `INTERNAL_ERROR` (`500`) — generic message in production; full error logged internally with `requestId`
