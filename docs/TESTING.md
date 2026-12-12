# Testing Guide — meh.

## Test Suites

1. **Unit Tests (`tests/unit/`)**:
   - `security-and-auth.test.ts`: Password hashing (`scrypt`), token HMAC hashing, timing-safe comparison, magic-byte image upload validation, rate limiter, currency/slug formatting, Safepay HMAC-SHA256 webhook signature verification.
   - `ai-rbac-and-validation.test.ts`: Verifies Admin AI RBAC permission enforcement across roles, Zod argument validation before DB access, and destructive confirmation permission gating.
2. **End-to-End Integration Tests (`tests/integration/mysql-e2e.test.ts`)**:
   - Runs migrations and seed against MySQL, then tests:
     - Customer registration & admin authentication
     - Product & variant CRUD
     - Negative stock prevention & concurrent checkout locking (`FOR UPDATE`)
     - Server-verified COD order creation, status progression, order tracking & cancellation restock
     - Financial analytics (Gross Revenue vs Net Revenue vs COGS vs Gross Profit)
     - Discount/coupon calculation & Pakistan city-based shipping rates
     - Admin AI tool execution + confirmation gating + Customer AI read-only tool isolation
     - CMS draft/preview/publish workflow
     - Safepay webhook idempotency (when `SAFEPAY_WEBHOOK_SECRET` is configured)

## Running Tests

```bash
npm test
```

> **Note:** Integration tests in `tests/integration/mysql-e2e.test.ts` require valid MySQL credentials in `.env` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`). If MySQL rejects the connection (e.g., `DB_PASSWORD` not yet configured), unit tests still run and integration tests report as skipped rather than silently faking database results.
