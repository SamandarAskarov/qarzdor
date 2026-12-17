# QARZDOR

A multi-tenant B2B SaaS for businesses in Uzbekistan to track customer debts, payments, and overdue balances, and to send Telegram reminders to customers who consent. The UI is in Uzbek (Latin) and amounts are in UZS.

**Stack:** Next.js 16 (App Router, Server Actions, Turbopack), React 19, strict TypeScript, Tailwind CSS 4, Radix UI primitives (shadcn-style components), Lucide, Supabase (Auth, Postgres, RLS), React Hook Form + Zod 4, Recharts, ExcelJS, PapaParse, Vitest + PGlite.

---

## 1. Features

| Area | What's implemented |
|---|---|
| Public site | Landing (`/`), pricing with comparison table, privacy, terms, 404. No fabricated testimonials, logos, or statistics. The product preview is labelled as sample data. |
| Auth | Email/password sign-up, login, forgot/reset password via Supabase Auth, email confirmation through `/auth/confirm` (token_hash flow), rate-limited actions, safe `next` redirects. |
| Onboarding | Business name, owner name, phone, business type, language, timezone (default `Asia/Tashkent`). Creates the company and makes the registrant its **owner**. Starts a 14-day BUSINESS trial. |
| Dashboard | Outstanding, overdue, customers with debt, paid today, and paid this month, all computed in SQL. Monthly debt/payment chart (6 or 12 months), top debtors, overdue list, due in the next 7 days, recent payments, activity feed, getting-started card. |
| Customers | Create, edit, archive/restore, and delete (only when the customer has no debts). Search, filters, pagination. Uzbek phone normalization with a duplicate-phone guard. Detail page shows balances, debts, payments, Telegram status, and history. |
| Customer import | CSV/XLSX wizard: upload → automatic column mapping (Uz/Ru/En headers) → preview → per-row validation and errors → skips in-file and existing-phone duplicates → plan-limit check → confirm. Downloadable template. |
| Debts | Create, edit title/description/due date, cancel with a reason. The **amount cannot be changed** after creation (enforced by a DB trigger and column grants). Status is derived: Unpaid / Partially paid / Paid / Overdue / Cancelled. |
| Payments | Cash ("Naqd pul"), bank transfer ("Bank oʻtkazmasi"), other ("Boshqa"). Must be greater than 0, cannot overpay, recorded in a transaction with a row lock, idempotent per submission. Payments are never edited: they are **voided** with a reason. Every change is in the audit log. |
| Reports | Collections by method, monthly series, aging buckets (1–7 / 8–30 / 31–60 / 60+ days), top debtors, date presets plus a custom range. CSV export on every plan; Excel export on BUSINESS and higher. |
| Telegram | Opt-in deep links (`t.me/<bot>?start=<token>`), with single-use, hashed, 7-day tokens. Webhook verifies the secret header. Manual reminders with a preview, automatic reminders (before the due date and on overdue days 1, 3, then weekly), deduplicated per day, retries, `/stop` opt-out, and a delivery log. The UI states plainly when the bot is not configured. |
| Team | Invite links (owner/admin), roles owner/admin/employee, role change, remove member. Member limits per plan. |
| Subscription | START / BUSINESS / PRO limits enforced **in the database**. An expired subscription makes the company read-only and keeps its data. Plan-change requests are recorded; activation is a manual, authorized step (see §8). Click/Payme are behind a provider interface but not implemented. |
| Settings | Company profile, reminder settings, personal profile, full data export. |

**Roles:** *owner*: everything. *admin*: all data operations and Telegram; no billing or team management. *employee*: can create customers, debts, and payments only; cannot void, cancel, export, or view reports.

---

## 2. Folder structure

```
qarzdor/
├─ supabase/migrations/
│  ├─ 20261217000001_schema.sql              tables, enums, constraints, indexes
│  └─ 20261217000002_security_and_logic.sql  RLS, grants, views, triggers, RPCs
├─ src/
│  ├─ proxy.ts                 session refresh + route protection (Next 16 "proxy" = middleware)
│  ├─ app/
│  │  ├─ (marketing)/          /, /pricing, /privacy, /terms
│  │  ├─ (auth)/               /login, /register, /forgot-password, /reset-password
│  │  ├─ auth/confirm/         email-link verification route
│  │  ├─ onboarding/           company creation
│  │  ├─ invite/[token]/       accept team invitation
│  │  ├─ dashboard/            all authenticated pages
│  │  ├─ actions/              server actions (auth, customers, debts, payments, …)
│  │  └─ api/
│  │     ├─ export/[entity]/   CSV/XLSX export (customers, debts, payments)
│  │     ├─ telegram/webhook/  Telegram bot webhook
│  │     └─ cron/daily/        subscription expiry + automatic reminders
│  ├─ components/{ui,app,shell,auth,onboarding,marketing}/
│  └─ lib/                     formatting, domain rules, validation, plans, auth context,
│                              supabase clients, telegram, billing, export/import, rate limit
├─ tests/
│  ├─ unit/                    pure logic (98 tests)
│  └─ db/                      real migrations on PGlite: RLS, RPCs, tenant isolation (21 tests)
├─ public/templates/           customer import template
├─ vercel.json                 cron schedule
└─ .env.example
```

---

## 3. Database schema & migrations

**Tables (all have RLS enabled):** `profiles`, `companies`, `company_members`, `customers`, `debts`, `payments`, `telegram_connections`, `notification_logs`, `activity_logs`, `subscriptions`, `subscription_events`, `invitations`.

**Views (`security_invoker`):** `debt_balances` (paid, remaining, status, days overdue) and `customer_balances`.

**Key design decisions**

- **Money is `bigint` whole so'm.** No floats anywhere, so arithmetic is exact.
- **Tenant isolation:** every row carries `company_id`. Policies use `current_company_id()`, which is derived from `auth.uid()` and never from the browser. Composite foreign keys (`debts → customers`, `payments → debts`) make cross-company references impossible.
- **Payments only through RPCs.** Clients have no INSERT/UPDATE grant on `payments`. `record_payment()` locks the debt row, rejects overpayment, and is idempotent on `(company_id, idempotency_key)`. `void_payment()` is the only way to reverse a payment.
- **Plan limits in SQL:** `plan_limits()`, `effective_subscription()`, `company_is_writable()`, and `company_feature()`. A trigger with an advisory lock enforces the customer limit; the invitation RPCs enforce member limits.
- **Audit trail:** triggers and RPCs write to `activity_logs`. Clients can read it but cannot write to it.

**Apply the migrations**

With the Supabase CLI:
```powershell
npx supabase link --project-ref <your-project-ref>
```
```powershell
npx supabase db push
```
Without the CLI, run the two files in `supabase/migrations/` **in order** in the Supabase Dashboard → SQL Editor.

---

## 4. Environment variables

Copy `.env.example` to `.env.local` (locally) or set these in Vercel → Project → Settings → Environment Variables.

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | public | e.g. `https://qarzdor.example`, used for email redirect links |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | anon/publishable key (safe in the browser; RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Used only by the Telegram webhook and the cron job (`src/lib/supabase/admin.ts` imports `server-only`) |
| `TELEGRAM_BOT_TOKEN` | **server only** | From @BotFather |
| `TELEGRAM_BOT_USERNAME` | server | Bot username without `@` |
| `TELEGRAM_WEBHOOK_SECRET` | **server only** | Random string (1–256 chars of `A-Za-z0-9_-`) |
| `CRON_SECRET` | **server only** | Vercel sends it as `Authorization: Bearer …` to cron routes |
| `CLICK_*`, `PAYME_*` | server only | Reserved; online payments are not implemented yet |

Never prefix secrets with `NEXT_PUBLIC_`.

---

## 5. Local development

Requires Node.js 20.9+ (tested with Node 22).

```powershell
npm install
```
```powershell
Copy-Item .env.example .env.local
```
Fill in the Supabase values (a free Supabase project works; apply the migrations first), then:
```powershell
npm run dev
```
Open http://localhost:3000. Without Supabase variables, public pages still render and protected pages redirect to `/login?setup=1` with a setup message.

| Script | Purpose |
|---|---|
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm run lint` | ESLint (flat config, `eslint-config-next`) |
| `npm test` | Vitest: unit + database tests (no Docker needed; uses PGlite) |
| `npm run build` | Production build |

---

## 6. Supabase configuration

1. **Authentication → Providers → Email:** enabled, "Confirm email" on (recommended).
2. **Authentication → URL Configuration:**
   - Site URL: your `NEXT_PUBLIC_APP_URL`
   - Redirect URLs: `https://<your-domain>/auth/confirm`, plus `http://localhost:3000/auth/confirm` for development.
3. **Authentication → Email Templates:** use the token-hash links so confirmation works server-side:
   - *Confirm signup:* `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}`
   - *Reset password:* `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
   (Translate the template text into Uzbek if you like.)
4. **Custom SMTP** (Project Settings → Auth): set this for production. The built-in sender is heavily rate-limited.
5. Apply the migrations (§3). The `handle_new_user` trigger creates `profiles` rows automatically.

---

## 7. Telegram bot setup

1. In Telegram, message **@BotFather** → `/newbot` → copy the token into `TELEGRAM_BOT_TOKEN` and the username into `TELEGRAM_BOT_USERNAME`.
2. Generate a webhook secret and put it in `TELEGRAM_WEBHOOK_SECRET`.
3. After deploying, register the webhook (replace the placeholders):
   ```powershell
   Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot<TOKEN>/setWebhook" -ContentType "application/json" -Body '{"url":"https://<your-domain>/api/telegram/webhook","secret_token":"<TELEGRAM_WEBHOOK_SECRET>","allowed_updates":["message"],"drop_pending_updates":true}'
   ```
4. Check it with `getWebhookInfo`:
   ```powershell
   Invoke-RestMethod "https://api.telegram.org/bot<TOKEN>/getWebhookInfo"
   ```
5. Optional: in BotFather, set `/setcommands` to `stop - Eslatmalarni toʻxtatish` and `help - Yordam`.

**Flow:** a user opens a customer → **Telegram havola** → sends the link to the customer → the customer presses *Start* → the bot confirms consent → reminders become possible. The customer can send `/stop` at any time, and a blocked bot is detected (HTTP 403) and treated as an opt-out. If the bot isn't configured, the webhook answers `503` and the UI says reminders are unavailable.

---

## 8. Deployment (Vercel)

1. Push the project to a Git repository and import it in Vercel (framework: Next.js; defaults are fine).
2. Set all environment variables from §4 for *Production* (and *Preview* if used; preview deployments should point at a **separate** Supabase project so test data never reaches production).
3. Deploy, then register the Telegram webhook (§7) and update Supabase redirect URLs (§6).
4. **Cron:** `vercel.json` schedules `GET /api/cron/daily` at `04:00 UTC` (09:00 Tashkent). It expires lapsed subscriptions and sends automatic reminders. Vercel sends `CRON_SECRET` automatically.

**Activating a subscription (manual, authorized).** No online payment is simulated. When a customer pays by invoice or bank transfer, an operator runs this in the Supabase SQL Editor (the function is not executable by app users):

```sql
select public.admin_set_subscription(
  p_company_id    => '<company uuid>',
  p_plan          => 'business',          -- start | business | pro
  p_status        => 'active',
  p_period_end    => now() + interval '1 month',
  p_provider      => 'manual',
  p_provider_event_id => 'INV-2026-0001',  -- your invoice/transfer reference
  p_amount        => 199000,
  p_note          => 'Bank transfer received');
```

Plan-change requests made in the app appear in `subscription_events` (`event_type = 'plan_change_requested'`).

---

## 9. Tests

```powershell
npm test
```

- **Unit tests (`tests/unit`, 98 tests):** UZS formatting and `parseMoneyInput`, date/timezone helpers, debt-status derivation, remaining balance, overpayment and invalid amounts, aging buckets, role permissions, plan limits and expiry, Zod schemas (phones, money, debts, payments, registration), Telegram secret verification and update parsing, reminder template, CSV formula-injection guard, XLSX output, import column mapping and validation, date ranges, rate limiting.
- **Database tests (`tests/db`, 21 tests):** run the **real migrations** in PGlite (in-process Postgres) with a Supabase-like `auth` schema and roles, then act as different users through RLS. They cover onboarding, customer and debt creation, duplicate phones, the immutable amount, partial and full payments, overpayment, idempotent and duplicate payments, voiding, employee permissions, overdue and aging, dashboard metrics, **tenant isolation** (read/update/insert/pay/cancel across companies, cross-company FKs), the START 100-customer limit, member limits, Telegram feature gating, the read-only expired state, protected subscription tables, Telegram linking/single-use/dedupe/opt-out, and reminder claim permissions.

**Results at hand-off:** `npm test` → 6 files, **119/119 passed**; `npm run typecheck` → clean; `npm run lint` → clean; `npm run build` → success (27 routes). A smoke test of the production server confirmed that public pages return 200, `/dashboard` redirects to login, unknown routes return 404, the webhook fails closed (503 when unconfigured), and the cron route returns 401 without its secret.

Not yet covered: browser end-to-end tests (e.g. Playwright) against a real Supabase project, and a live Telegram round trip. Both need real credentials.

---

## 10. Known limitations & next steps

- **Online payments (Click / Payme) are not implemented.** `src/lib/billing` defines the provider interface; implement `createCheckout` and the webhook handlers, then call `admin_set_subscription` from a verified webhook.
- **Rate limiting is in-memory** per server instance. For a global limit on Vercel, back `src/lib/rate-limit.ts` with Upstash Redis / Vercel KV. Supabase Auth also applies its own limits.
- **Invitations are links**, not emails. The owner copies and sends the link. Adding an email provider (e.g. Resend) is a small change in `actions/team.ts`.
- **One workspace per user** (`company_members.user_id` is unique). Multiple branches (PRO, marked "tez kunda" on the pricing page) and switching between workspaces are not built.
- **Russian UI** is selectable in onboarding but not translated. All strings are Uzbek (Latin).
- **Permissions** are fixed per role. "Advanced permissions" (PRO) is not implemented beyond the three roles.
- **Reminder delivery** happens synchronously in the daily cron (up to 500 per run). For larger volumes, move to a queue.
- `npm audit` reports advisories in transitive dependencies. Review them with `npm audit` before going to production.
- E2E browser tests and a monitoring/alerting setup (e.g. Sentry) are recommended next steps.
