# HomeServe

**Website and operations platform for HomeServe, a home-renovation business in Delhi NCR.**

One Next.js app runs the whole business: the public site that brings in leads, and three signed-in portals (admin, homeowner, contractor) that carry each lead through site visit, quotation, project and milestone payments, then warranty and maintenance.

![Next.js 14](https://img.shields.io/badge/Next.js-14.2-black?logo=next.js)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Node 22](https://img.shields.io/badge/Node-22.x-339933?logo=node.js&logoColor=white)
![Private](https://img.shields.io/badge/licence-private-lightgrey)

---

## Contents

- [What's inside](#whats-inside)
- [How a project flows](#how-a-project-flows)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Commands](#commands)
- [Testing and quality checks](#testing-and-quality-checks)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Project status](#project-status)
- [Documentation](#documentation)

---

## What's inside

| Area                  | Who uses it                 | Highlights                                                                                                                                                                                |
| --------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public site**       | Visitors                    | Services, themes, projects, blog, locations, FAQs, cost estimate, legal pages, and the lead form at `/get-started`. SEO: sitemap, robots, Open Graph images                               |
| **Admin portal**      | HomeServe staff             | Leads, site visits, quotation builder, projects and bookings, milestone payments, customers, maintenance, support tickets, contractor applications, team and users. **TOTP MFA required** |
| **Homeowner portal**  | Customers                   | Requests, quotations (view and accept), Razorpay payments, project progress, warranty claims, reviews, maintenance membership, support, notifications                                     |
| **Contractor portal** | HomeServe's site contractor | Assigned jobs and site visits, notifications, profile                                                                                                                                     |

Public signup only ever creates **homeowner** accounts. Admin and contractor accounts are created with a local script (see [step 4](#4-create-an-admin-account)).

## How a project flows

```
Lead form ─► Lead ─► Site visit ─► Quotation ─► Accepted ─► Project ─► Milestone payments ─► Warranty
(/get-started)  (admin)   (admin/contractor)  (admin)   (homeowner)   (booking)   (Razorpay)
```

- **Payment split.** The standard split is **30 / 40 / 30**: advance, work in progress, completion and handover. It lives in one place, `DEFAULT_PAYMENT_SPLIT` in `src/lib/payments/split.ts`, mirrored in SQL by migration 031.
- **Stored milestones win.** When a quotation is accepted, its own payment schedule is stored as the project's milestones. Screens show the **stored** titles and percentages, and billing always charges the **stored** amount. If a stored amount is missing, the request fails with a clear error; it is never recalculated.
- **Payments** go through Razorpay Orders and Checkout. A signed webhook confirms them, and settlement and refunds run in SQL functions.
- **Maintenance memberships** are rolled over and reminded by a daily cron job (`/api/cron/memberships`, 03:30 UTC).

## Tech stack

| Layer               | Choice                                                                              |
| ------------------- | ----------------------------------------------------------------------------------- |
| Framework           | Next.js 14.2 (App Router), React 18, TypeScript 5 (`strict`)                        |
| Styling             | Tailwind CSS 3.4, `@tailwindcss/typography`, framer-motion, lucide-react            |
| Data / auth / files | Supabase: Postgres with RLS on every table, Auth (email, Google, TOTP MFA), Storage |
| Payments            | Razorpay                                                                            |
| Messaging           | Resend (email), Twilio (SMS and WhatsApp)                                           |
| Validation          | Zod                                                                                 |
| Tests               | Vitest 5                                                                            |
| Hosting             | Vercel, Node 22.x                                                                   |

## Getting started

### Prerequisites

- **Node 22.x** and npm (`nvm use` reads `.nvmrc`; `package.json` `engines` pins 22.x).
- A **Supabase** project you own. Use a separate project for development, not production.
- **Razorpay test keys** if you want to try payments.

### 1. Install

```bash
git clone https://github.com/Arnavparashar/renovation_app.git
cd renovation_app
npm install                  # also installs the pre-commit hook
cp .env.example .env.local   # then fill in the values
```

### 2. Set up the database

In the Supabase **SQL Editor**, run every file in `supabase/migrations/` **in numeric order (001 → 032)**. Migration 006 also loads the service catalogue, so there is no separate seed step. Full setup: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

> **Known issue:** on a fresh database, migration **026** fails because it re-creates a policy that 016 already created. The fix is tracked as [BUILD-PLAN T2.6](docs/BUILD-PLAN.md).

### 3. Configure Supabase Auth

In the Supabase dashboard, enable **Email** auth (and **Google** if you use it), and add `<NEXT_PUBLIC_APP_URL>/auth/callback` as a redirect URL.

### 4. Create an admin account

```bash
node scripts/set-role.mjs you@example.com admin "Full Name" "InitialPassword"
```

The script uses the service-role key from `.env.local`, so only run it locally. On first visit to `/admin`, the admin has to set up TOTP MFA.

### 5. Run it

```bash
npm run dev    # http://127.0.0.1:3000
```

The dev server listens on `127.0.0.1` only, so it can't be reached from other devices on your network. That is intentional ([T1.2b](docs/BUILD-PLAN.md)).

## Environment variables

Copy `.env.example` to `.env.local`. **Never commit real values.** In production, set them in Vercel.

| Name                                                                                       | Kind              | Used for                                                           |
| ------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                | public            | Supabase connection                                                |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                | **server secret** | Server-side admin client, `scripts/set-role.mjs`                   |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`                                                              | public            | Checkout                                                           |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`                                                   | server secret     | Orders and refunds                                                 |
| `RAZORPAY_WEBHOOK_SECRET`                                                                  | server secret     | Webhook signature check                                            |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`                                  | server            | Email                                                              |
| `LEADS_NOTIFY_EMAIL`                                                                       | server            | Inbox that receives an email for every new lead                    |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WHATSAPP_NUMBER` | server            | SMS and WhatsApp                                                   |
| `NEXT_PUBLIC_APP_URL`                                                                      | public            | Absolute URLs, SEO (`http://127.0.0.1:3000` locally)               |
| `NEXT_PUBLIC_ANALYTICS_ENABLED`                                                            | public            | `true` turns on Vercel Web Analytics (off by default)              |
| `CRON_SECRET`                                                                              | server secret     | Protects `/api/cron/memberships`                                   |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                       | server secret     | Optional: shared rate limits across instances (in-memory fallback) |

More detail: [AGENTS.md › Env variables](AGENTS.md#env-variables-names-only).

## Commands

| Command                                                                          | What it does                          |
| -------------------------------------------------------------------------------- | ------------------------------------- |
| `npm run dev`                                                                    | Dev server on http://127.0.0.1:3000   |
| `npm run build` / `npm start`                                                    | Production build / serve it           |
| `npm test`                                                                       | Unit tests (Vitest)                   |
| `npm run test:e2e`                                                               | End-to-end smoke tests (Playwright)   |
| `npm run lint`                                                                   | ESLint                                |
| `npx tsc --noEmit`                                                               | Type-check                            |
| `npx prettier --check .`                                                         | Formatting check                      |
| `node scripts/set-role.mjs <email> <admin\|contractor> ["Full Name" "Password"]` | Create or promote an internal account |

## Testing and quality checks

- **Unit tests** use Vitest with a Node environment. Put a test next to the code it tests as `*.test.ts`. Route handlers are tested with an in-memory fake Supabase client (`src/test/fake-supabase.ts`) that never touches a database. SQL migration checks live in `supabase/tests/`.
- **E2E smoke tests** use Playwright (`tests/e2e/`). `npm run test:e2e` builds and serves the app with placeholder service settings, so it never talks to a real Supabase, Razorpay, Resend or Twilio account. Run `npx playwright install chromium` once first.
- **Pre-commit hook** (Husky + lint-staged) runs `eslint --fix` and Prettier on staged files. A commit with lint errors is rejected.
- **CI** (`.github/workflows/ci.yml`) runs on pushes to `main` and on pull requests into `main`: formatting, type-check, lint and unit tests first, then the build and the E2E smoke tests.

Before opening a pull request, all of these should pass on Node 22:

```bash
npm ci && npm run build && npx tsc --noEmit && npm run lint && npm test
```

## Deployment

The app is hosted on **Vercel** (`vercel.json`): a Next.js build plus one daily cron job that calls `/api/cron/memberships` with `CRON_SECRET` as a Bearer token. Set all the environment variables above in the Vercel project. Service setup for Supabase, Razorpay, Resend and Twilio is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Security model in one line:** RLS is on for all 32 tables, but most route handlers use the service-role client, so authorization is enforced in app code (`requireAuthApi` / `requireAdminApi` plus ownership checks). Keep those checks whenever you change a route.

## Project structure

```
.github/workflows/     CI
src/
  middleware.ts        rate limiting, role gate for the portals, admin MFA
  app/                 routes: public pages, admin/, homeowner/, contractor/, api/
  components/          UI by domain; primitives in ui/
  lib/                 Supabase clients, domain logic (payments, quotations, maintenance, ...), validation, SEO
  test/                test helpers
  types/
supabase/
  migrations/          001–032, applied in order
  seeds/               source rows for the service catalogue (loaded by migration 006)
  tests/               static checks for migrations
scripts/               set-role.mjs
docs/                  audit, build plan, deployment, incident response, compliance
specs/                 PRD.md
```

## Project status

Work follows the ordered task list in [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md). Known issues and tech debt are listed in [AGENTS.md](AGENTS.md#known-issues--tech-debt). Notable open items:

- **Migration 031** (30/40/30 as the default split) is written and tested but not yet applied to the live database ([T2.1b](docs/BUILD-PLAN.md)).
- **Dependency upgrades:** Next.js 15 ([T1.2c](docs/BUILD-PLAN.md)) and Zod 4 ([T1.2d](docs/BUILD-PLAN.md)) are needed to clear the remaining `npm audit` findings.
- **Security follow-ups** from the [security audit](docs/SECURITY-AUDIT.md): admin MFA enforced in the database ([T2.8](docs/BUILD-PLAN.md)), status-transition checks ([T2.9](docs/BUILD-PLAN.md)) and small hardening ([T2.10](docs/BUILD-PLAN.md)).
- **Rate limiting** is shared across instances once the Upstash env vars are set; until then each instance limits on its own.

## Documentation

| Doc                                                    | What's in it                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                                 | **Start here.** Stack, structure, schema summary, conventions, known issues, decisions |
| [specs/PRD.md](specs/PRD.md)                           | Product requirements, priorities and open questions                                    |
| [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md)               | Ordered task list with status                                                          |
| [docs/AUDIT.md](docs/AUDIT.md)                         | Repository audit and column-level database schema                                      |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)               | Supabase, Razorpay, Resend, Twilio and Vercel setup, step by step                      |
| [docs/INCIDENT_RESPONSE.md](docs/INCIDENT_RESPONSE.md) | Data-breach runbook                                                                    |
| [docs/DPA_INVESTIGATION.md](docs/DPA_INVESTIGATION.md) | Vendor data-processing agreement status                                                |
| [docs/SUPABASE_AUDIT.md](docs/SUPABASE_AUDIT.md)       | Supabase dashboard settings to verify                                                  |
| [docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md)       | Backend security review (2026-11-19) and open findings                                 |

## Licence

Private. All rights reserved.
