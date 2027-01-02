# Ticketopia

**Your Ticket, A New Journey.** An authorized secondary ticket resale marketplace for Bangladesh (BDT, English UI), built as a CSE thesis prototype.

Ticketopia is not a primary booking platform. A ticket can be sold only when the provider has authorized resale **and** the individual ticket is eligible. Providers, payments, payouts, email and SMS are **simulated**.

## Features

- **Public site:** search and browse, ticket details, how verification works, policies and support.
- **Buyers and sellers:** KYC, ticket submission, listings, checkout, refunds, disputes, payouts and notifications.
- **Admin:** users, KYC, verification, providers, moderation, transactions, finance, audit log, settings and a research lab.
- **Security:** a one-time code at every login, Argon2id passwords, role checks on the server, signed private file links.
- **Design:** responsive, with light, dark and system themes. Blue `#2563EB`, green `#16A34A`, orange `#FA5E06`, white.

**Languages:** English and Bangla (Anek Bangla). Bangla text lives in `src/lib/bn.json`; add an entry for each new English string.

**Help Center:** `/help-center` sends requests to the admin support inbox. `/support` redirects there.

**Identity verification:** three steps with a camera-only selfie and GPS location. A browser cannot prove a selfie is genuine, so an admin reviews each one.

## SSLCommerz payments

1. Create a free [sandbox store](https://developer.sslcommerz.com/registration/).
2. Set `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` and `APP_URL` in `.env`. For bKash, also set the four `BKASH_*` values. Buyers see the methods that are configured; with none, buying is disabled.
3. For live payments set `PAYMENT_MODE=live`, register your server's public IP with SSLCommerz for refunds, and set the IPN URL to `<API URL>/payments/sslcommerz/ipn`.

Orders are confirmed only after the server checks the payment with SSLCommerz. Risky payments are held (audit action `PAYMENT_RISK_HOLD`) for an admin to cancel and refund. Run the worker so refunds get confirmed.

## Stack

Next.js 16 · React 19 · TypeScript 6 · Tailwind CSS 4 · Prisma 7 · PostgreSQL · Zod 4 · Vitest 5 · Node.js 24

## Local setup

You need Node.js 24 and an empty PostgreSQL database.

```bash
cp .env.example .env          # set DATABASE_URL and SESSION_SECRET
npm ci
npx prisma generate
npx prisma migrate deploy
npm run db:seed               # demo data, development only
npm run dev
```

Run `npm run worker` in a second terminal for payment timeouts and auto-completion.

- Site: `http://localhost:3000`
- Admin: `http://admin.localhost:3000/login`
- Health: `/api/health` · API description: `/api/openapi`

**Login codes:** delivery is simulated. Demo accounts see their code on the Verify OTP page (in production only with `SHOW_DEMO_OTP=true`); other accounts’ codes are printed in the server log.

Admin accounts can sign in on the main site too, to buy and sell. Only admins can use the admin panel, and an admin cannot approve their own items.

### Demo accounts (development only)

| Role | Email | Password |
| --- | --- | --- |
| Super admin | `superadmin@ticketopia.dev` | `Super#Admin1` |
| Admin | `admin@ticketopia.dev` | `Admin#Pass1` |
| Seller (approved) | `seller@ticketopia.dev` | `Seller#Pass1` |
| Seller (under review) | `newseller@ticketopia.dev` | `Seller#Pass1` |
| Buyer | `buyer@ticketopia.dev` | `Buyer#Pass1` |
| Buyer | `buyer2@ticketopia.dev` | `Buyer#Pass1` |

Admin accounts use the admin login page. These passwords are public. Never use them on a deployed site.

### Supabase

Use the **Session pooler** connection string. To verify the server certificate, download the CA certificate from the database settings and add `?sslmode=verify-full&sslrootcert=./supabase-ca.crt` to the URL.

If the tables were created outside Prisma, mark the migration as applied once: `npx prisma migrate resolve --applied 20261225161206_init`.

## URLs

| Area | Address |
| --- | --- |
| Public | `ticketopia.com/` |
| Buyer and seller | `ticketopia.com/user/...` |
| Admin | `admin.ticketopia.com/...` |
| API | `api.ticketopia.com/...` |

Locally the API stays at `/api`. In production set these **before building**:

```bash
APP_URL=https://ticketopia.com
NEXT_PUBLIC_API_URL=https://api.ticketopia.com
COOKIE_DOMAIN=.ticketopia.com
```

Point the three DNS names at the same app. Payment webhooks use `api.ticketopia.com/payments/webhook/<gateway>`.

## Docker

```bash
export SESSION_SECRET=$(openssl rand -hex 32)
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
docker compose up --build
```

This starts PostgreSQL, the app and the worker. Keep the database password, because the volume remembers the first one. For a local demo only, seed with `docker compose exec -e SEED_DEMO=true app npm run db:seed`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run worker` | Background jobs |
| `npm run typecheck` | Type check |
| `npm test` | Tests (needs a **disposable**, seeded database in `DATABASE_URL`) |
| `npm run db:seed` | Demo data |

## Project layout

```
src/app/(site)    public pages
src/app/user      sign-in and buyer/seller dashboard
src/app/admin     admin panel
src/app/api       REST API
src/server        business logic, policy engine, payments, jobs
src/proxy.ts      subdomain routing and cross-origin rules
prisma            schema, migration, seed
```

## Before going live

- Sign resale agreements with providers and replace the simulated adapters.
- Connect real payment, payout, email and SMS services.
- Get legal review of fees, refunds and holding buyers' money.
- Move rate limits to a shared store such as Redis, behind a proxy that sets the client IP.
- Use object storage for uploads.
- Use a new `SESSION_SECRET`; an old one remains in Git history.
