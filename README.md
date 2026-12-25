# Ticketopia — Authorized Secondary Ticket Resale Marketplace

**Your Ticket, A New Journey.** — Bangladesh market, BDT (৳), English UI.

Ticketopia is a complete full-stack marketplace for the **authorized resale of previously issued tickets**.
It is explicitly **not** a primary booking platform: nothing becomes purchasable unless the provider has
authorized Ticketopia as a resale intermediary **and** the individual ticket proves eligible under the
provider's policy. This two-level authorization model is the platform's core research contribution and is
implemented as a real, auditable policy engine — not a claim.

---

## 1. Quick start (this sandbox)

```bash
npm install                 # install dependencies
npx prisma migrate deploy   # apply migrations (SQLite in this environment)
npm run db:seed             # seed demo data (dev/demo only, clearly labelled in UI)
npm run dev                 # Next.js dev server on 0.0.0.0:3000
npm run worker              # background job worker (second terminal / process)
```

The preview panel serves the app on port 3000. Health check: `GET /api/health`.
OpenAPI description: `GET /api/openapi`.

### Demo credentials (seeded, development only)

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `superadmin@ticketopia.dev` | `Super#Admin1` |
| Admin | `admin@ticketopia.dev` | `Admin#Pass1` |
| Seller (KYC approved) | `seller@ticketopia.dev` | `Seller#Pass1` |
| Seller (KYC under review) | `newseller@ticketopia.dev` | `Seller#Pass1` |
| Buyer | `buyer@ticketopia.dev` | `Buyer#Pass1` |
| Buyer | `buyer2@ticketopia.dev` | `Buyer#Pass1` |

---

## 2. Implemented modules

### Public website
`/` (hero, search, categories, featured listings, how-it-works, verification explainer, benefits, safety,
FAQ, seller CTA), `/tickets` (search + category/type/sort filters), `/tickets/[id]` (detail with public
attribute form, price breakdown incl. platform fee, authorization & provenance panel), `/categories/[key]`,
plus `/how-it-works`, `/verification`, `/sell`, `/safety`, `/pricing`, `/refund-policy`, `/about`,
`/contact` (working form → support queue), `/faq`, `/terms`, `/privacy`, `/login`, `/register`,
`/forgot-password`, `/verify-email` helper flows.

### Authentication & accounts
- Argon2id password hashing (`@node-rs/argon2`), server-side sessions (HttpOnly cookie, 7-day TTL,
  sha256-hashed tokens), uniform login failures, brute-force rate limits.
- Email OTP verification (6-digit, hashed at rest, 10-min expiry, max 5 attempts), phone OTP flow,
  password reset via OTP (invalidates all sessions).
- Roles: `USER`, `ADMIN`, `SUPER_ADMIN`; seller capability gated by KYC approval. **All permissions are
  enforced server-side** in API handlers and services; UI hiding is cosmetic only.

### Seller workflows
- Identity verification (NID / birth certificate / driving licence / passport + live selfie), trust-team
  review, payout account management (bKash / bank, verification state).
- Ticket submission (multipart) with category-specific attribute forms (bus/train/ship/flight/movie/event/
  park), documents (front/back/PDF/screenshot/QR/authority evidence) with MIME + magic-byte validation,
  private storage.
- Hybrid verification pipeline (10 stages) producing VERIFIED / REQUIRES_REVIEW / RESALE_INELIGIBLE /
  VERIFICATION_UNAVAILABLE decisions with reasons, risk score, duplicate detection and provenance.
- Listing creation (price verified against the provider adapter, `0 < price ≤ official` enforced with
  Decimal), pause/resume/cancel, moderation queue, expiry.

### Buyer workflows
- Browse/search/filter, purchase (state machine guarded), mock-gateway checkout, purchase dashboard with
  state timeline, financial breakdown + ledger, digital download of the **provider-approved** transferred /
  reissued ticket via signed URLs, receipt confirmation, refund requests (online copy), disputes, buyer KYC
  optional/risk-based.

### Financial workflows
- Fee policy `F = max(20, 0.02 × P)` (configurable via `fee_policy` setting, versioned on every listing /
  transaction). Buyer pays the fee; sellers list free.
- Payment abstraction: `MockGateway` (sandbox, labelled) + credential-gated `BkashGateway` /
  `SslcommerzGateway` adapters that **refuse to fabricate responses** without credentials.
- Hardcopy split payment (fee online, ticket price directly to seller, COD supported, acknowledgement
  evidence) vs online full payment; webhook receiver (HMAC-verified, replay/duplicate-safe);
  idempotency keys on every payment/refund; financial ledger with separate entries for ticket price,
  platform fee, courier fee, refunds and payouts; refund lifecycle (approval ≠ processed; duplicate
  execution blocked; fee ordinarily non-refundable with explicit platform-caused exception).
- Seller payouts: eligibility after completion, dispute holds, review → process → paid/failed lifecycle
  through a clearly labelled simulated disbursement provider.

### Fulfillment & transaction state machine
- Formal state machine (`src/lib/enums.ts`) with legal-transition validation and a journalled
  `TransactionEvent` for every hop.
- Hardcopy: arrange handover (safe-public-place hint, never home addresses) or courier with COD; seller
  acknowledgement + buyer confirmation with evidence files.
- Online copy: provider-approved `REQUEST_TRANSFER` / `REQUEST_REISSUE` → deliverable artefact → dashboard
  download (+ count). The seller's original ticket is never forwarded when provider approval is required.
- Auto-completion: `scheduled end + 24h` grace (category-specific end rules), job-driven, idempotent,
  dispute-suspending; `CompletionRecord` explicitly notes auto-completion does **not** prove travel.

### Notifications
Central service with templates, per-category/channel user preferences, delivery logs, in-app inbox,
simulated EMAIL/SMS/PUSH channels (SMTP / BD SMS gateway / FCM switch by env), queued via the job system;
notification failure never rolls back transactions; no QR/PNR/passwords in insecure channels.

### Admin panel (`/admin`)
Dashboard (live statistics), users (suspend/activate; role changes super-admin only), KYC review (signed
document previews), ticket verification queue (manual review decisions), providers & authorization
(status transitions with mandatory evidence, policy versioning), listing moderation (re-verifies all
policy gates at approval time), transactions (cancel; state timeline), refunds, payouts, disputes,
notification & support management, append-only audit log, system settings (fee policy editing, validated
and audited).

### Research Lab (`/admin/research`, admin-only)
- Three seeded synthetic scenarios (authorization gate, faults/duplicates/policy violations, fraud &
  authority) with 22 labelled test cases and ground truth.
- Run **B1 (identifier-only)**, **B2 (capability-based)**, **B3 (proposed two-level + hybrid)**; per-case
  drill-down; comparison matrix of decision accuracy, false authorization / rejection / fraud-acceptance
  rates, verification coverage, manual review rate, duplicate operation rate, recovery success, latency.
- Results export as JSON stamped `SYNTHETIC_SIMULATION`. Nothing in the Lab represents real provider
  behaviour.

### REST API & OpenAPI
All mutations are REST endpoints under `/api/*` (Zod-validated, session-authenticated, RBAC-enforced,
audited); `GET /api/openapi` documents the full surface. Business logic lives in service layers
(`src/server/**`) — never in route handlers or components.

---

## 3. Architecture

```
src/
  app/                    # Next.js App Router pages + REST API routes
    (site)/               # public marketplace
    (auth)/               # login/register/forgot-password
    dashboard/            # buyer + seller area (server components + client action widgets)
    admin/                # admin panel (14 modules)
    api/                  # REST API (auth, profile, kyc, tickets, listings, transactions,
                          #   checkout, payments webhook, refunds, payouts-accounts, files,
                          #   notifications, contact, research, admin/*, health, openapi)
  components/             # design system (ui/*), market/*, dashboard/*, admin/*
  lib/                    # db client, enums/statuses/state machine, utils, money formatting
  server/                 # service layer (business logic)
    auth.ts               # argon2id, sessions, RBAC guards
    policy/engine.ts      # two-level authorization + eligibility engine (core research)
    policy/research.ts    # B1/B2/B3 decision functions + metrics (pure, unit-tested)
    providers/            # adapter interface, simulated provider, registry + operation logs
    payments/gateways.ts  # mock + credential-gated bKash/SSLCommerz adapters
    verification.ts       # 10-stage hybrid verification pipeline
    listings.ts           # listing lifecycle + moderation
    transactions.ts       # purchase, state machine, fulfillment, completion, disputes
    refunds.ts payouts.ts pricing.ts notifications.ts storage.ts audit.ts research.ts
    jobs/scheduler.ts     # DB-backed queue runner
prisma/                   # schema (45 models), migrations, seed
scripts/worker.ts         # background worker process
tests/                    # Vitest unit + integration suites (38 tests)
```

### Database
45-model normalized schema (see `prisma/schema.prisma`): users/sessions/OTP, KYC, providers +
authorizations + evidence + policy versions + provider operations, tickets + documents + verifications +
seller authority + eligibility + fraud assessments, listings + events, transactions + events + payments +
webhooks + refunds + refund transactions + payouts + ledger, fulfillment + completion + disputes,
files, notifications (templates/preferences/devices/delivery logs), audit events, jobs, settings,
categories, contact messages, research scenario/experiment/result.

- **Money is `Decimal` everywhere** (Prisma Decimal / decimal.js) — no floats.
- Timestamps stored in UTC; display localized.
- Statuses are constrained strings (SQLite has no Prisma enums); the state machine is enforced in code.
- Indexes on all hot query paths; unique constraints for idempotency keys and codes.

### Documented deviations (this environment)
| Spec | This build | Why |
| --- | --- | --- |
| PostgreSQL | SQLite file DB (`db/custom.db`) | No Postgres server in sandbox; schema is portable — swap `provider` to `postgresql` in production. |
| Redis + BullMQ | DB-backed `Job` table + worker process (`npm run worker`) | No Redis available; same idempotency/retry/audit semantics, transport swap only. |
| S3-compatible storage | Private filesystem + HMAC-signed, 5-min download URLs | S3 adapter slot exists in `storage.ts`; keys/validation identical. |
| Real provider integrations | Clearly labelled `SimulatedProvider` (deterministic, fault-injectable) | No signed provider agreements or credentials exist; the adapter interface + registry are production-ready, and REAL adapters throw rather than fake success. |
| Playwright E2E | Vitest unit + DB-integration suites (38 tests) | Browser downloads unavailable in the sandbox; critical journeys additionally verified end-to-end manually (documented below). |

---

## 4. Environment variables

Copy `.env.example` → `.env` and fill in. Highlights:

- `DATABASE_URL` — SQLite file (sandbox) or PostgreSQL URL (production).
- `SESSION_SECRET` — HMAC secret for signed URLs/webhooks (change in production).
- `PAYMENT_MODE=sandbox|live` — `live` **disables the mock checkout entirely**.
- `NOTIFY_EMAIL_MODE` / `NOTIFY_SMS_MODE` / `NOTIFY_PUSH_MODE` — `simulated` or real provider mode.
- `BKASH_*`, `SSLCOMMERZ_*`, `SMTP_*`, `SMS_*`, `FCM_*` — integration credentials (adapters refuse to
  initialize without them and never fabricate responses).

---

## 5. Commands

```bash
npm run dev            # development server (port 3000)
npm run worker         # background job worker
npm run worker:dev     # worker with react-server conditions for tsx
npm run build          # prisma generate + production build
npm start              # production server (port 3000)
npm run lint           # ESLint (next/core-web-vitals + TS)
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit + integration suites
npm run db:migrate     # create/apply a migration (dev)
npm run db:deploy      # apply migrations (production)
npm run db:seed        # seed demo data (dev/demo only)
npm run db:reset       # reset database + reseed
```

---

## 6. Deployment

### Docker (production parity: Postgres + Redis)

```bash
docker compose up --build            # app on :3000, postgres on :5432
docker compose exec app npx prisma migrate deploy
docker compose exec app npm run db:seed   # demo data only — skip in real production
```

`docker-compose.yml` provisions Postgres 16 and mounts the app; the Dockerfile builds the production
bundle. Swap `DATABASE_URL` to the Postgres URL and `provider = "postgresql"` in `prisma/schema.prisma`
(status columns remain strings — they are validated in code, which keeps the schema portable).

### Production checklist
1. Set a strong `SESSION_SECRET`; set `PAYMENT_MODE=live` only with executed gateway agreements.
2. Run `prisma migrate deploy` (never `db push`) in production.
3. Run the worker process alongside the web server (one instance; the Job table claims work atomically).
4. Point health probes at `/api/health`; scrape `/api/openapi` for the API contract.
5. Replace the simulated provider adapters with real ones only after a signed authorization exists —
   register the REAL adapter in `src/server/providers/registry.ts`; the platform logs every operation.

---

## 7. End-to-end journeys verified

All of the following were executed against the running app (API-level, real DB):

1. **Register → email OTP → login** (OTP hashed, throttled, attempt-capped).
2. **Buyer purchases an e-ticket** → mock gateway success → state
   `AWAITING_PAYMENT → PAYMENT_CONFIRMED → FULFILLMENT_PROCESSING`.
3. **Seller triggers provider-approved transfer** → `REQUEST_TRANSFER` logged (SIMULATED) → deliverable
   created → `FULFILLED → AWAITING_COMPLETION → GRACE_PERIOD`; ledger records price + fee exactly.
4. **Grace elapses → worker auto-completes** → `AUTO_COMPLETED → COMPLETED`, `CompletionRecord(AUTO)`,
   payout `PENDING → ELIGIBLE`, seller-payout ledger leg written, notifications sent.
5. **Admin payout processing** → `ELIGIBLE → PROCESSING → PAID` (simulated disbursement, ledger entry).
6. **Refund** → request → admin approve → gateway refund executed (idempotent) → ledger `REFUND_OUT` →
   original payment `REFUNDED` → status `PROCESSED`.
7. **Hardcopy purchase → fee-only payment → dispute** → payout held, admin resolution recorded.
8. **Seller ticket submission (multipart)** → hybrid pipeline → provider eligibility confirmed →
   `VERIFIED` (duplicate PNR path, blocklisted-status path and provider-timeout path also verified).
9. **Listing creation** → official price verified via adapter (৳1,200), overpriced listing rejected,
   admin moderation → `ACTIVE`.
10. **Research Lab** → B1/B2/B3 experiments executed: B3 = 100% decision accuracy, 0% false authorization;
    B1 = 10% accuracy / 90% false authorization; B2 = 10% / 80% — the model's thesis demonstrated.
11. **KYC review** → approve seller → seller capabilities unlock.

---

## 8. Known limitations

- **No real provider is integrated.** Every provider response is `SimulatedProvider` output, deterministically
  generated from configuration and clearly labelled in the UI, logs and research exports. Provenance
  (`REAL_INTEGRATION | SIMULATED | MANUAL_REVIEW | USER_SUBMITTED`) is recorded on every decision.
- **No real gateway is integrated.** bKash/SSLCommerz adapters exist and are credential-gated; without
  credentials they throw instead of faking success. The mock gateway is disabled when `PAYMENT_MODE=live`.
- **No real payout disbursement.** Payout processing runs through a labelled simulated provider.
- **Email/SMS/Push are simulated** (delivery logs record `SIMULATED`); configure SMTP/SMS/FCM keys to switch.
- **Buyer KYC is not enforced** (risk-based by design); hardcopy handover honesty relies on evidence
  collection, not GPS (GPS is never treated as identity per the spec).
- **Auto-completion is operational only** — it does not prove travel/attendance (recorded verbatim on the
  completion record).
- **Playwright E2E** is not installed (no browser downloads in the sandbox); Vitest covers engine, state
  machine, money, adapters and DB workflows.
- **Bangla localization** is not implemented (architecture ready: all strings flow through components;
  `locale` field exists on users).

## 9. External approvals still required before live operation

1. Signed resale-intermediary agreements with each provider (bus operators, railway, launch operators,
   airlines, cinema chains, event organizers, parks) + evidence registration in the admin panel.
2. bKash merchant/aggregator credentials and SSLCommerz store credentials (including payout permission —
   collection does not automatically imply third-party payouts).
3. Legal review of fee/refund/custody terms for Bangladesh (the platform deliberately avoids escrow
   claims until a payment partner confirms fund custody support).
4. SMS gateway / SMTP / FCM accounts and sender-ID registration.
5. A production PostgreSQL instance, Redis (optional, for BullMQ) and S3-compatible storage credentials.
