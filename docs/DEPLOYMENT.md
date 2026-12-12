# Deployment & Production Preparation — meh.

## 1. Environment & Secrets Checklist

- Set `NODE_ENV=production`
- Set `NEXT_PUBLIC_APP_URL=https://yourdomain.pk`
- Generate a cryptographically strong `AUTH_SECRET` (`openssl rand -hex 32`)
- Use dedicated least-privilege MySQL credentials (avoid `root` in production)
- Configure `GEMINI_API_KEY` for AI agents
- Configure `SAFEPAY_ENV=production`, `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET` after merchant approval
- Optionally configure `STORAGE_PROVIDER=cloudinary` (`CLOUDINARY_*`) and `EMAIL_PROVIDER=resend` (`RESEND_API_KEY`) for stateless multi-instance hosting

## 2. Database Migration & Admin Bootstrap

```bash
npm run db:migrate
npm run db:seed
```

Change the seeded `admin@meh.pk` password immediately after first login or set `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env` prior to seeding.

## 3. Database Backup & Recovery

Run scheduled backups via `npm run db:backup` (writes timestamped `.sql` snapshots to `database/backups/` using `mysqldump --single-transaction`).

To restore from backup:

```bash
mysql -h <host> -u <user> -p <database> < database/backups/<snapshot>.sql
```

## 4. Domain, DNS & HTTPS

- Point your primary domain (`A` / `CNAME`) to your Node/Next.js host or reverse proxy (Nginx / Cloudflare / Vercel).
- Enforce **HTTPS (TLS 1.2+)** in production so HTTP-only cookies with `secure: true` are transmitted exclusively over encrypted connections.
- Register your production Safepay webhook endpoint: `https://yourdomain.pk/api/payments/safepay/webhook`.

## 5. Production Build & Start

```bash
npm ci
npm run typecheck
npm run build
npm run start
```
