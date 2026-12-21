# Renozo: Deployment Guide

How to stand up a Renozo environment (development, staging or production) from this repository. Environment variable **names** are listed here; never commit their values.

## Prerequisites

- Node **22.x** and npm (`.nvmrc`, `package.json` `engines`)
- A Supabase project (https://supabase.com); use separate projects for development and production
- A Razorpay account (https://razorpay.com); test keys for development
- A Resend account (https://resend.com) for email
- A Twilio account (https://twilio.com) for SMS and WhatsApp
- A Vercel account (https://vercel.com)

---

## 1. Supabase

1. **Create a project.**
2. **Apply the schema.** In the **SQL Editor**, run every file in `supabase/migrations/` in numeric order, **001 → 032**. Each file builds on the previous ones.
   - Migration **006** loads the service catalogue (72 services) idempotently, so there is no separate seeding step. `supabase/seeds/001_services.sql` is the source those rows were copied from. Don't run it after the migrations: it has no conflict handling and fails on the duplicate rows.
   - **Known issue:** on a fresh database, **026** fails because it re-creates the `admin_audit_log: admin select` policy that 016 created ([BUILD-PLAN T2.6](BUILD-PLAN.md)).
3. **Auth providers.** Authentication → Providers: enable **Email**, and **Google** if you use it.
4. **Auth URLs.** Authentication → URL Configuration: set the Site URL to `NEXT_PUBLIC_APP_URL` and add `<NEXT_PUBLIC_APP_URL>/auth/callback` as a redirect URL.
5. **MFA.** Authentication → Multi-Factor: enable **TOTP**. The admin portal requires it (`src/middleware.ts`, `requireAdminApi()`).
6. **Keys.** From Settings → API, copy the values for `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key is server-only.
7. **Dashboard checklist.** Work through [SUPABASE_AUDIT.md](SUPABASE_AUDIT.md): private buckets, auth rate limits, email confirmation, JWT expiry and data region.

## 2. Admin and contractor accounts

Public sign-up only ever creates **homeowners**: the database ignores any role sent by the browser (migration 018). Create or promote internal accounts locally with the service-role key in `.env.local`:

```bash
node scripts/set-role.mjs <email> <admin|contractor|homeowner> ["Full Name"] ["InitialPassword"]

# examples
node scripts/set-role.mjs you@example.com admin                                     # promote an existing account
node scripts/set-role.mjs site@example.com contractor "Full Name" "InitialPassword"  # create the contractor
```

On first visit to `/admin`, an admin is sent to `/admin/mfa/setup` to enrol TOTP, and to `/admin/mfa/verify` on later sign-ins.

## 3. Razorpay

1. Dashboard → Settings → API Keys: generate keys. Use test keys outside production.
2. Set `NEXT_PUBLIC_RAZORPAY_KEY_ID` (Checkout), plus `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (server: orders and refunds).
3. Dashboard → Webhooks: add `<NEXT_PUBLIC_APP_URL>/api/payments/razorpay/webhook` with a secret (set it as `RAZORPAY_WEBHOOK_SECRET`) and subscribe to the events the handler processes:
   - `payment.captured`, `order.paid`
   - `payment.failed`
   - `refund.created`, `refund.processed`

   The webhook is the authoritative payment confirmation. Every event is applied by an idempotent SQL function, so Razorpay's retries are safe.

## 4. Resend (email)

1. Add and verify a sending domain. With the sandbox sender, mail only reaches the Resend account owner.
2. Create an API key and set `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `RESEND_FROM_NAME`.

## 5. Twilio (SMS / WhatsApp)

1. Get a phone number. For WhatsApp, use the Twilio Sandbox until a sender is approved.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (E.164) and `TWILIO_WHATSAPP_NUMBER` (`whatsapp:+…`).

## 6. Environment variables

Set these in Vercel → Project Settings → Environment Variables. Locally, copy `.env.example` to `.env.local`.

| Variable                                                                                   | Scope             | Used for                                                                                                                 |
| ------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                | Public            | Supabase connection                                                                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                | **Server secret** | Server-side admin client, `scripts/set-role.mjs`                                                                         |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`                                                              | Public            | Razorpay Checkout                                                                                                        |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`                                                   | Server secret     | Orders and refunds                                                                                                       |
| `RAZORPAY_WEBHOOK_SECRET`                                                                  | Server secret     | Webhook signature check                                                                                                  |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`                                  | Server            | Email                                                                                                                    |
| `LEADS_NOTIFY_EMAIL`                                                                       | Server            | Inbox that receives an email for every new lead; empty = none sent                                                       |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WHATSAPP_NUMBER` | Server            | SMS and WhatsApp                                                                                                         |
| `NEXT_PUBLIC_APP_URL`                                                                      | Public            | Absolute URLs, SEO, server-action allowed origin. A Vercel production build fails if it is unset, localhost or not https |
| `NEXT_PUBLIC_ANALYTICS_ENABLED`                                                            | Public            | `true` turns on Vercel Web Analytics; leave unset until the DPDP consent question (PRD Q3) is settled                    |
| `CRON_SECRET`                                                                              | Server secret     | Bearer token Vercel Cron sends to `/api/cron/memberships`                                                                |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                       | Server secret     | Optional. Distributed rate limiting; without them each instance uses its own in-memory limiter                           |

Full details: [AGENTS.md › Env variables](../AGENTS.md#env-variables-names-only).

## 7. Vercel

1. Vercel → New Project → import the GitHub repository. The Next.js app is at the **repository root**, so leave Root Directory empty.
2. Node.js version: **22.x** (Project Settings → General).
3. Add the environment variables from §6 for Production (and Preview, with test keys).
4. **Analytics (optional):** once the consent question (PRD Q3) is settled, enable Web Analytics in Vercel (Project → Analytics) and set `NEXT_PUBLIC_ANALYTICS_ENABLED=true`. Only public pages are measured, without query strings.
5. Deploy. `vercel.json` sets the build and one cron job: `/api/cron/memberships`, daily at 03:30 UTC (term rollover, renewal reminders and expiry notices).

Every pull request gets a preview deployment, and `main` deploys to production.

## 8. Post-deployment checklist

- [ ] `/` loads; `/get-started` submits a lead that appears in `/admin/leads`
- [ ] `/signup` creates a homeowner account (no role choice is offered)
- [ ] An admin (created with `set-role.mjs`) is forced through TOTP setup before `/admin` opens
- [ ] Quotation flow: admin creates and sends a quotation → homeowner accepts → a project with its payment milestones appears
- [ ] A Razorpay test payment completes, and the webhook delivery shows `200` in the Razorpay dashboard
- [ ] Email arrives via Resend; SMS via Twilio (if a phone number is set)
- [ ] `/maintenance` shows the service catalogue
- [ ] The cron job runs (Vercel → Project → Cron Jobs) and returns `200`

## 9. Home maintenance and memberships

Migrations 011–016 add the maintenance catalogue, requests, memberships and payments. Nothing is priced or switched on by default:

1. **Services** (`/admin/maintenance/services`): review the included / not-included wording and set indicative prices. A blank price shows "Quoted after inspection".
2. **Plans** (`/admin/maintenance/plans`): the Essential, Plus and Complete plans are inactive drafts with no price. A plan can't be activated without an annual price ([BUILD-PLAN T5.1](BUILD-PLAN.md)).
3. **Payments:** memberships and request charges use the same Razorpay keys and webhook as renovation payments. Memberships are one-time annual orders; monthly auto-debit would need Razorpay Subscriptions and is not enabled.
4. **Warranty:** on each project (`/admin/projects/[id]`), record the handover date and warranty period from the project agreement.
5. **Offline payments:** `/admin/maintenance/[id]` records money received outside Razorpay (UPI, cash, cheque) with a reference. `/admin/maintenance/memberships` can sell or grant a membership directly. Online payments are refunded through Razorpay; offline refunds are recorded here, and Renozo returns the money itself.
6. **Audit log:** `/admin/maintenance/audit` lists who changed prices, plans, warranty, payments and refunds. Entries are append-only.

## 10. Local development

```bash
nvm use                      # Node 22
npm install                  # also installs the pre-commit hook
cp .env.example .env.local   # fill in development values
npm run dev                  # http://127.0.0.1:3000 (bound to localhost on purpose)
```

Checks to run before a pull request (all must pass on Node 22):

```bash
npm ci && npm run build && npx tsc --noEmit && npm run lint && npm test
```

## 11. Branches and releases

- `main` is production. Work happens on short-lived branches (`feat/…`, `fix/…`, `chore/…`) merged through a pull request.
- CI (`.github/workflows/ci.yml`) runs on every pull request into `main` and on pushes to `main`.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`…).

For the folder layout, see [README › Project structure](../README.md#project-structure) and [AGENTS.md › Repo structure](../AGENTS.md#repo-structure).

## 12. Rolling back a release

1. **App:** in Vercel → Deployments, open the last good deployment and choose **Promote to Production** (instant rollback). It takes effect without a rebuild and does not change git.
2. **Git:** revert the bad commit on `main` (`git revert <hash>`) so the next deploy does not bring it back. Do not force-push.
3. **Environment variables:** a promoted deployment keeps the values it was built with. If the problem was a variable, fix it and redeploy.
4. **Database:** migrations are not undone by rolling back the app. Write a new forward migration that reverses the change; restore from a backup only for lost or corrupted data ([DATABASE.md](DATABASE.md) §11.1).
5. **Check:** `/api/health` returns `{"status":"ok"}`, then sign in and open one booking.
