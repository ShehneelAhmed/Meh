# API Documentation — meh.

All mutating endpoints validate payloads with **Zod**, enforce **same-origin CSRF checks**, apply **rate limiting** on sensitive routes, and return structured JSON errors `{ error, code, details? }`.

## Public & Customer Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Verifies MySQL pool connectivity |
| `POST` | `/api/auth/register` | Register customer account and set HTTP-only session cookie |
| `POST` | `/api/auth/login` | Authenticate customer and create session |
| `POST` | `/api/auth/logout` | Revoke customer session |
| `GET/PATCH` | `/api/auth/me` | Fetch or update authenticated customer profile & addresses |
| `GET` | `/api/products` | Search, filter (`category`, `collection`, `segment`, `size`, `color`, `minPrice`, `maxPrice`), sort, paginate catalog |
| `GET/POST` | `/api/products/[slug]` | Fetch product detail + variants + reviews; `POST` submits a product review |
| `GET/POST/PATCH` | `/api/cart` | Fetch cart totals, add variant to cart, update qty or apply coupon code |
| `GET/POST` | `/api/wishlist` | Fetch or toggle product in wishlist |
| `POST` | `/api/checkout` | Server-verified transactional checkout (COD or Safepay initiation) with idempotency key |
| `GET` | `/api/orders/track` | Track order by `orderNumber` (requires owner session or matching checkout `email`) |
| `POST` | `/api/payments/safepay/webhook` | Verified HMAC-SHA256 Safepay webhook with idempotency via `payment_webhooks` |
| `GET` | `/api/payments/safepay/verify` | Server-side verification of Safepay tracker status |
| `GET/POST/DELETE` | `/api/account/addresses` | Manage customer shipping addresses |
| `GET/POST` | `/api/account/returns` | Submit/list return & exchange requests for delivered orders |
| `POST` | `/api/account/password` | Update customer password |
| `POST/DELETE` | `/api/newsletter` | Subscribe or unsubscribe with consent token |
| `POST` | `/api/contact` | Submit customer inquiry to `contact_messages` |
| `GET` | `/api/shipping/cities` | List active Pakistan delivery cities |
| `POST` | `/api/ai/assistant` | Read-only Customer AI Fashion Assistant (Gemini) |

## Protected Admin Endpoints (`/api/admin/*`)

All routes require an active `meh_admin_session` HTTP-only cookie and per-action RBAC permission.

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `POST` | `/api/admin/auth/login` | Public | Authenticate admin user |
| `GET/POST` | `/api/admin/auth/session` | Authenticated | Get current admin or logout |
| `GET` | `/api/admin/analytics` | `orders.read` | KPIs, 30-day revenue/profit series, best sellers, audit logs |
| `GET/POST/PATCH` | `/api/admin/products` | `products.read` / `products.write` | List/CSV export, upsert product+variants, bulk actions, CSV import |
| `GET/DELETE` | `/api/admin/products/[id]` | `products.read` / `products.delete` | Get full product detail or soft-delete |
| `GET/POST` | `/api/admin/inventory` | `inventory.read` / `inventory.write` | Variant stock list, valuation, logs, add/remove/set adjustment |
| `GET/PATCH/POST` | `/api/admin/orders` | `orders.read` / `orders.write` / `orders.refund` | Orders, status transitions, courier tracking, returns & refunds |
| `GET/PATCH` | `/api/admin/customers` | `customers.read` / `customers.write` | Customer directory, order history, support messages |
| `GET/POST/DELETE` | `/api/admin/categories` | `products.read` / `categories.write` | Categories & collections CRUD |
| `GET/POST/PATCH/DELETE` | `/api/admin/marketing` | `marketing.read` / `marketing.write` | Discounts, coupons, BOGO, campaigns, usage analytics |
| `GET/POST` | `/api/admin/finance` | `finance.read` / `finance.write` | Financial ledger, COD tracking, expenses, transactions |
| `GET/POST` | `/api/admin/customize` | `customize.read` / `customize.write` | Draft/publish site config, themes, sections, banners, navigation |
| `GET/POST` | `/api/admin/shipping` | `orders.read` / `shipping.write` | Pakistan shipping zones & city rates |
| `GET/POST` | `/api/admin/settings` | `settings.write` | Commerce config, integration status, templates, subscribers |
| `GET/POST/PATCH` | `/api/admin/users` | `users.manage` | Admin accounts, roles, permissions, audit trail |
| `POST` | `/api/admin/upload` | `products.write` | Validated image upload (Local or Cloudinary) |
| `GET/POST` | `/api/admin/ai` | `ai.use` | Admin Gemini AI Command Center chat & history |
| `POST` | `/api/admin/ai/confirm` | `ai.destructive` | Confirm or reject pending sensitive AI actions |
