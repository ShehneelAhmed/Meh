# meh. — AI-Powered Fashion E-Commerce Platform

## 1. Project Overview

**meh.** is a commercial-grade, fully dynamic, MySQL-backed fashion e-commerce platform tailored for Pakistan (PKR / Rs.). Every commercial detail—brand name, logo, favicon, theme colors, typography, announcement bar, navigation, footer, banners, homepage sections, products, variants, inventory, discounts, coupons, shipping zones, and store policies—is stored in MySQL and controllable from the protected Admin Dashboard without editing source code.

## 2. Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts
- **Backend**: Next.js Route Handlers, Server-Side Services & Repositories, Zod validation, Edge CSRF & Security Headers Middleware
- **Database**: MySQL 8.0 (`mysql2/promise` connection pool, transactions, `FOR UPDATE` row locking, SQL migrations, seed & backup scripts)
- **Authentication & Security**: `scrypt` password hashing, `timingSafeEqual` verification, HTTP-only signed/DB-backed customer & admin sessions, granular RBAC permissions, rate limiting, magic-byte upload validation
- **AI Agents**: Google Gemini (`@google/genai`) with separate Admin AI Operations Agent (function calling + RBAC + confirmation gating + audit logs) and read-only Customer Fashion Assistant
- **Payments & Logistics**: Cash on Delivery (COD) + provider-independent Safepay Pakistan adapter (`sandbox` / `production` + HMAC-SHA256 webhook verification + idempotency), city-based Pakistan shipping zones, Cloudinary/local storage adapter, Resend/log email adapter

## 3. Prerequisites

- **Node.js** 20+ (verified on Node v26.13.1) & **npm**
- **MySQL Server 8.0+** (and optionally **MySQL Workbench 8.0** for visual administration)
- **Google Gemini API Key** (for Admin & Customer AI assistants)
- **Safepay Merchant Account** (for live/sandbox online payments)

## 4. Installation Instructions

```bash
cd D:\Projects\meh
npm install
```

## 5. MySQL Workbench Setup

1. Open **MySQL Workbench 8.0** and connect to your local MySQL instance (`127.0.0.1`, port `3306`, user `root` or a dedicated app user).
2. You can inspect or run queries against `meh_ecommerce` directly in Workbench after running migrations.
3. For production, create a dedicated least-privilege MySQL user instead of `root`:
   ```sql
   CREATE DATABASE IF NOT EXISTS meh_ecommerce CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'meh_app'@'localhost' IDENTIFIED BY 'strong-password-here';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON meh_ecommerce.* TO 'meh_app'@'localhost';
   FLUSH PRIVILEGES;
   ```

## 6. Database Creation and Migrations

Migrations automatically create `meh_ecommerce` (if permitted) and apply all SQL files in `database/migrations/` (`001_initial_schema.sql`, `002_cms_promotions_ai.sql`) tracked in `schema_migrations`:

```bash
npm run db:migrate
```

To create a SQL backup in `database/backups/`:

```bash
npm run db:backup
```

## 7. Seed Instructions

Populate initial RBAC roles/permissions, bootstrap Super Admin, demo customer, categories, collections, sizes, colors, 12 products with variant inventory, Pakistan shipping zones, coupons (`WELCOME10`, `MEH500`), dynamic website settings, themes, banners, and homepage sections:

```bash
npm run db:seed
```

## 8. Environment Variable Setup

Copy `.env.example` to `.env` in the project root (`D:\Projects\meh\.env`) and configure your values. Never commit `.env` or expose secrets.

### Required Variables
| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` or `production` |
| `NEXT_PUBLIC_APP_URL` | Base URL (e.g. `http://localhost:3000` or `https://yourdomain.pk`) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_CONNECTION_LIMIT` | MySQL 8.0 connection configuration (`meh_ecommerce`) |
| `AUTH_SECRET` | Random 32+ character secret for session token HMAC hashing |
| `SESSION_TTL_HOURS`, `ADMIN_SESSION_TTL_HOURS` | Customer & Admin session lifetimes |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Bootstrap Super Admin credentials used by `db:seed` |

### Optional / Integration Variables
| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Required to activate Admin AI Command Center & Customer Fashion Assistant (`gemini-2.5-flash`) |
| `SAFEPAY_ENV`, `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, `SAFEPAY_WEBHOOK_SECRET` | Required for Safepay hosted checkout & webhook signature verification (`sandbox` or `production`) |
| `STORAGE_PROVIDER`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | `local` (default, saves to `public/uploads/`) or `cloudinary` |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | `log` (default) or `resend` / `smtp` |
| `COURIER_PROVIDER`, `TCS_API_KEY` | `manual` (default) or `tcs` |

## 9. Admin Login Setup

1. Ensure `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are set in `.env`, then run `npm run db:seed`.
2. Visit `http://localhost:3000/admin/login` and sign in with your seeded Super Admin credentials.
3. Create additional role-scoped admins (`Store Manager`, `Inventory Manager`, `Order Manager`, `Marketing Manager`) under **Admin → Admins & RBAC**.

## 10. Gemini API Configuration

1. Obtain an API key from Google AI Studio.
2. Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash` in `.env`.
3. Restart the server. Both `/admin/ai` and the storefront Customer Stylist widget will connect automatically.

## 11. Safepay Sandbox and Production Configuration

1. Obtain merchant keys from your Safepay dashboard.
2. Set `SAFEPAY_ENV=sandbox` (or `production`), `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET` in `.env`.
3. Point Safepay webhooks to `https://yourdomain.pk/api/payments/safepay/webhook`.
4. All online payments are verified via HMAC-SHA256 webhook signatures and server-side tracker checks—redirects never mark an order paid on their own.

## 12. Local Development Commands

```bash
npm run dev
```

- Storefront: `http://localhost:3000`
- Admin Dashboard: `http://localhost:3000/admin`

## 13. Testing Commands

```bash
npm run typecheck   # npx tsc --noEmit
npm run lint        # eslint .
npm test            # vitest run (unit + live MySQL E2E tests)
```

See [docs/TESTING.md](./docs/TESTING.md) and [docs/API.md](./docs/API.md).

## 14. Production Build

```bash
npm run build
npm run start
```

## 15. Deployment Instructions

See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for the complete HTTPS, DNS, MySQL backup/recovery, and production checklist.
