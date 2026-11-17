# AGENTS.md: HomeServe

Single source of truth for anyone (human or agent) working in this repo. Requirements live in [specs/PRD.md](specs/PRD.md), the task queue in [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md) and the full audit in [docs/AUDIT.md](docs/AUDIT.md). Don't duplicate them here; link instead.

## Project overview

HomeServe is a home-renovation business serving Delhi NCR. This repo is its website and operations platform:

- a public marketing site with a lead form (`/get-started`)
- an **admin** portal: leads → site visits → quotations → projects, milestone payments, maintenance, support
- a **homeowner** portal: requests, quotation acceptance, Razorpay payments, project tracking, warranty, maintenance membership
- a **contractor** portal for HomeServe's own site contractor: assigned jobs and visits

Scope and priorities are in [specs/PRD.md](specs/PRD.md).

## Tech stack & versions

| Layer | Choice |
|---|---|
| Runtime | Node **22.x** (`.nvmrc`, `package.json` `engines`), npm |
| Framework | Next.js 14.2.35 App Router, React 18, TypeScript 5 (`strict`) |
| Styling | Tailwind CSS 3.4, `@tailwindcss/typography`, framer-motion, lucide-react |
| Data / auth / files | Supabase (Postgres + RLS, Auth with email/password, Google OAuth and TOTP MFA, Storage) |
| Payments | Razorpay Orders + Checkout + signed webhook |
| Messaging | Resend (email), Twilio (SMS/WhatsApp) |
| Validation | Zod |
| Hosting | Vercel (with a daily cron, see `vercel.json`) |

## Repo structure

| Path | What lives there |
|---|---|
| `.github/workflows/ci.yml` | CI: install, type-check, lint, build on Node from `.nvmrc` |
| `.husky/`, `.lintstagedrc.json`, `.prettierrc.json` | Pre-commit hook (inactive), lint-staged, Prettier config |
| `src/middleware.ts` | POST rate limiting, role gate for `/admin` `/homeowner` `/contractor`, admin MFA (aal2) |
| `src/app/` | Routes. Public pages at the top level; portals in `admin/`, `homeowner/`, `contractor/`; route handlers in `api/` |
| `src/components/` | UI by domain (`home`, `maintenance`, `themes`, `support`, …); primitives in `ui/` |
| `src/lib/supabase/` | `client.ts` (browser, anon), `server.ts` (SSR, anon + cookies), `admin.ts` (**service role, server-only**) |
| `src/lib/<domain>/` | Domain logic: `maintenance`, `support`, `notifications`, `payments`, `razorpay`, `themes`, `blog`, `services`, `contractor-applications`, `contractor` |
| `src/lib/api-auth.ts` | `requireAuthApi()` / `requireAdminApi()` for route handlers |
| `src/lib/validations/` | Shared Zod schemas (domain schemas live in `src/lib/<domain>/schemas.ts`) |
| `supabase/migrations/` | Ordered SQL migrations `NNN_name.sql` (001–030) |
| `supabase/seeds/` | Service catalogue seed |
| `scripts/set-role.mjs` | Create or promote admin and contractor accounts (service role, local only) |
| `docs/` | `AUDIT.md`, `BUILD-PLAN.md`, `DEPLOYMENT.md` (setup), `INCIDENT_RESPONSE.md` (breach runbook), `DPA_INVESTIGATION.md`, `SUPABASE_AUDIT.md` (dashboard checklist) |
| `specs/` | `PRD.md` |

## Supabase schema & RLS summary

32 tables, **RLS enabled on all of them**. Column-level detail, enums, functions and triggers are in [docs/AUDIT.md §4 and §9](docs/AUDIT.md#9-schema-column-level).

| Domain | Tables |
|---|---|
| Identity | `user_profiles` (role: homeowner / contractor / admin), `contractor_profiles` |
| Leads → projects | `renovation_requests` (leads), `site_visits`, `quotations`, `bookings` (projects and instant jobs), `milestones`, `payments`, `project_updates`, `project_messages`, `project_photos`, `warranty_requests`, `reviews` |
| Catalogue | `services` |
| Maintenance | `customer_properties`, `maintenance_services`, `maintenance_plans`, `maintenance_subscriptions`, `maintenance_requests`, `maintenance_visits`, `maintenance_request_events`, `maintenance_request_media`, `subscription_usage`, `maintenance_payments` |
| Support | `support_tickets`, `support_ticket_messages` |
| Compliance / ops | `notification_logs`, `admin_audit_log`, `erasure_requests`, `erasure_audit_log`, `contractor_applications`, `theme_saves` |

RLS model:
- **Reads:** owner, assigned technician or admin. Published `reviews` are publicly readable.
- **Writes:** mostly admin-only. Homeowners can write their own profile, properties, project messages and warranty requests, and can accept quotations; guard triggers protect sensitive columns.
- `theme_saves` has no policies (service role only).
- Payment, refund and erasure functions are `SECURITY DEFINER`, with EXECUTE revoked from client roles.

**Storage:** `avatars` (public), `project-media`, `lead-attachments`, `maintenance-media` (all three private).

Most route handlers use the service-role client, so **authorization is enforced in app code** (`requireAuthApi` / `requireAdminApi` + ownership checks). Keep those checks whenever you touch a route.

## Env variables (names only)

Template: `.env.example` (names only).

| Name | Scope | Used for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **server secret** | `src/lib/supabase/admin.ts`, `scripts/set-role.mjs` |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | public | Checkout |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | server secret | Orders, refunds |
| `RAZORPAY_WEBHOOK_SECRET` | server secret | Webhook signature check |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME` | server | Email |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WHATSAPP_NUMBER` | server | SMS / WhatsApp |
| `NEXT_PUBLIC_APP_URL` | public | Absolute URLs, SEO, server-action allowed origin |
| `CRON_SECRET` | server secret | Bearer token for `/api/cron/memberships` |
| `LEADS_NOTIFY_EMAIL` | server | **Planned (T4.1):** the single inbox that receives new-lead emails (Q11) |

## Commands

| Command | Purpose |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run build` | Production build |
| `npm run lint` | ESLint (`next/core-web-vitals`, `next/typescript`) |
| `npx tsc --noEmit` | Type-check |
| `npx prettier --check .` | Formatting check (reformat pending) |
| `node scripts/set-role.mjs <email> <admin\|contractor> ["Full Name" "Password"]` | Create or promote an internal account |

There is no test command yet ([BUILD-PLAN M3](docs/BUILD-PLAN.md)).

## Coding conventions

These describe how the existing code is written:

- **TypeScript:** `strict`. Import with `@/…` (alias for `src/`). `any` is allowed by lint config but avoid it.
- **Formatting:** Prettier (`.prettierrc.json`: single quotes, no semicolons, trailing commas, width 120); `eslint-config-prettier` turns off conflicting lint rules. The one-time reformat of existing code is pending (Phase 3 group E). The pre-commit hook (`.husky/pre-commit` → lint-staged) is committed but **not active** until the owner enables it.
- **Components:** Server Components by default; add `'use client'` only for interactivity. Page-specific client pieces sit next to their `page.tsx` (e.g. `QuotationBuilder.tsx`); shared ones go in `src/components/<domain>/`.
- **Styling:** Tailwind utility classes. Merge with `cn()` from `src/lib/utils.ts`.
- **Route handlers:**
  1. Authenticate first with `requireAuthApi()` / `requireAdminApi()`.
  2. Validate the body with a Zod schema (`src/lib/<domain>/schemas.ts`).
  3. Whitelist writable fields; never spread the request body into a write.
  4. On failure, log `console.error('[route/tag]', error.code)` and return a generic message, without leaking DB errors.
- **Supabase:**
  - Use `server.ts` in server code and `client.ts` in the browser.
  - `admin.ts` (service role) only in server files, and only when RLS can't express the access.
  - Money and status transitions go through the SQL functions (`settle_payment`, `refund_*`, …).
- **Migrations:** new numbered file `NNN_description.sql`. Fix forward with a new migration rather than editing an applied one (existing precedent: 007, 023, 024). Every new table must get RLS enabled and its policies (precedent: 011 creates the maintenance tables, 012 adds their RLS).
- **Dynamic route `params`:** currently mixed (`Promise<…>` in 22 files, plain object in 20). Match the file you're editing.

## Known issues & tech debt

Tracked as tasks in [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md); evidence is in [docs/AUDIT.md](docs/AUDIT.md).

1. **Local Node is 24** on the owner's machine while the project pins 22. Verify on Node 22.
2. **npm audit:** 19 vulnerabilities (1 critical, 9 high).
3. **`src/lib/supabase/admin.ts`** lacks `import 'server-only'`.
4. **CI** (`.github/workflows/ci.yml`) is in the repo now but has not run on GitHub yet (branch not pushed).
5. **Migration 026** re-creates policy `admin_audit_log: admin select` (already created in 016), so fresh replays fail. Live DB state is UNVERIFIED.
6. **Rate limiting** is in memory, i.e. per serverless instance.
7. **14 route handlers** lack Zod schemas. `POST /api/quotations` trusts client-computed totals.
8. **Services content** exists twice: static `src/lib/services/data.ts` (public pages, the source of truth per Q2) and DB `services` (admin catalogue, bookings). Public pages must not show DB-only fields.
9. **`/projects` gallery** uses stock images.
10. **Overlapping code:** three auth-helper modules (`lib/api-auth.ts`, `lib/maintenance/auth.ts`, `lib/maintenance/page-auth.ts`).
11. **No tests.** Prettier reformat and hook activation pending (Phase 3).
12. **Lint:** 3 `react-hooks/exhaustive-deps` warnings.
13. **Stale docs:** `docs/DEPLOYMENT.md` §1 lists only migration 001 and an outdated admin-promotion step.
14. **Quote accept** (`src/app/api/quotations/[id]/accept/route.ts`) ignores the milestone-insert result. Its fallback split is 30/40/30 vs 20/40/40 in the DB trigger.
15. **Legacy name "HomeServe AI"** remains only in code comments and in the sender domain `homeserveai.com` (kept until PRD Q12). List: [AUDIT §10](docs/AUDIT.md#10-legacy-name-homeserve-ai). Don't change it before T4.7 is approved.

## Decision log

| Date | Decision | Reason |
|---|---|---|
| 2026-11-17 | Scope option **A**: everything stays in scope. P0 = public site, leads, admin, homeowner portal. P1 = contractor portal, maintenance/memberships | Owner decision |
| 2026-11-17 | `homeserve-ai/` stays the git root; `.github/` will be moved into it (BUILD-PLAN T1.4) | Owner decision; CI currently can't run |
| 2026-11-17 | Planning material (blueprint, `.docx`, HTML reports, `.bob/`) moved to `../../homeserve-planning/`, never committed | Owner decision; not code |
| 2026-11-17 | The blueprint is input only. Where it conflicts with code, code wins and the blueprint claim is marked UNVERIFIED | Owner decision |
| 2026-11-17 | Pin Node **22.x** (`.nvmrc`, `engines`) | Owner states Vercel uses 22.x (Vercel setting itself not visible in repo) |
| 2026-11-17 | Reverted the local `package-lock.json` changes from a Windows `npm install` | Owner decision; keep the lockfile as committed |
| 2026-11-17 | Product name is **HomeServe**; it is not an AI product. Renamed in docs and in the `package.json`/`package-lock.json` `name` field (`homeserve`). Source occurrences listed in AUDIT §10, changes pending (T4.7); folder rename proposed in Phase 3 | Owner decision |
| 2026-11-17 | Q2: public services pages use only `src/lib/services/data.ts`; no DB-only fields on public pages (verified already true: T4.5 Done) | Owner decision |
| 2026-11-17 | Q3: analytics = Vercel Web Analytics; DPDP consent requirement still to be confirmed before going live | Owner decision |
| 2026-11-17 | Q5: set lead targets after a 4–8 week baseline once analytics is live | Owner decision |
| 2026-11-17 | Q7: distributed rate limiting with Upstash Redis + `@upstash/ratelimit`, free tier | Owner decision |
| 2026-11-17 | Q8: maintenance plans stay inactive until priced. Q9: retention job stays unscheduled until periods are confirmed | Owner decision |
| 2026-11-17 | Q10: email the admin via Resend for each new lead (recipient still open, Q11). F-04 testimonials confirmed | Owner decision |
| 2026-11-17 | Q1, Q4, Q6 remain open. The owner runs the Q6 read-only check; agents must not touch the live DB | Owner decision |
| 2026-11-17 | Q11: new-lead emails go to one fixed inbox set by env `LEADS_NOTIFY_EMAIL`. Q12 (real production domain) opened; sender domain and site URL stay as they are until then | Owner decision |
| 2026-11-17 | Naming: Razorpay checkout name becomes `'HomeServe'` (T4.7); `.env.example` gets `RESEND_FROM_NAME=HomeServe` (Phase 3); lockfile `name` change kept; the owner renames the folder personally after Phase 3 | Owner decision |
| 2026-11-17 | Phase 3 runs on branch `chore/phase3-restructure`: a local commit per group, no push; Prettier reformat last, in its own commit | Owner decision |
| 2026-11-17 | **T1.1 build fix:** `src/app/{opengraph-image,icon,apple-icon}.tsx` now `export const runtime = 'edge'`. Root cause: the Node build of `@vercel/og` bundled in Next 14.2.35 (the latest 14.x) calls `path.join(import.meta.url, '../font.ttf')`; on Windows `path.join` rewrites the `file://` URL into a backslash path, so `fileURLToPath` throws `Invalid URL`. Linux is unaffected. The edge build loads its assets through the bundler and avoids this. Trade-off: the three images are rendered per request instead of at build time | Smallest change that fixes the build on Windows without a Next major upgrade. Verified under `next start`: all three return 200 `image/png` at 32×32, 180×180 and 1200×630; OG image checked visually |
| 2026-11-17 | Found: the committed `package-lock.json` is out of sync (`npm ci` fails: missing `@emnapi/core`, `@emnapi/runtime`). Not fixed; awaiting approval (T1.1a) | The owner previously chose to keep the lockfile as committed |
| 2026-11-17 | **T1.1a:** regenerated the lockfile on Node 22.23.5 / npm 10.9.9 with `npm install --package-lock-only` (owner-approved). +29/−15 lines: adds `@emnapi/core` and `@emnapi/runtime` 1.11.3, records root `engines`, and adjusts the `peer` metadata flag on 15 packages. **No package version changed.** Verified: clean `npm ci` OK, build, tsc and lint pass | Makes `npm ci` (and therefore CI) work |
| 2026-11-17 | **Phase 3 group B:** deleted the 3 one-off theme scripts and `src/components/motion/Magnetic.tsx`; moved `DEPLOYMENT.md`, `INCIDENT_RESPONSE.md`, `DPA_INVESTIGATION.md`, `SUPABASE_AUDIT.md` to `docs/`; merged the two identical `MarkRead.tsx` files into `src/components/notifications/MarkRead.tsx` | Approved Phase 3 rows 6–9 |
| 2026-11-17 | **Phase 3 group C:** uninstalled 12 unused packages (`@radix-ui/react-{avatar,dialog,dropdown-menu,label,select,separator,slot,tabs,toast}`, `react-hook-form`, `@hookform/resolvers`, `date-fns`); 51 packages left the tree; no other package version changed. npm audit unchanged at 19 (1 critical, 9 high, 9 moderate) | Approved Phase 3 row 10; none were referenced anywhere |
| 2026-11-17 | **Phase 3 group D:** CI moved into `.github/workflows/ci.yml` (no `working-directory`, Node from `.nvmrc`; jobs, triggers and `NEXT_PUBLIC_APP_URL` unchanged). `.env.local.example` → `.env.example` (names only; `AUTH_SECRET` and `NEXT_PUBLIC_APP_NAME` dropped; `RESEND_FROM_NAME=HomeServe`; `RESEND_FROM_EMAIL` kept as-is per Q12). `.gitignore` ignores `.env` and `.env.*` except `.env.example`. Razorpay checkout name → 'HomeServe' (T4.7). New dev deps: `prettier` ^3.9.6 (pinned to the version `resend` already used, so no existing package changed), `eslint-config-prettier` ^10.1.8, `husky` ^9.1.7, `lint-staged` ^17.6.1 (needs Node ≥ 22.22.1). Prettier style chosen to match the existing code. Hook files added but not activated | Approved Phase 3 rows 11–13 + naming |

## Rules for agents

1. Before every task, read this file, [specs/PRD.md](specs/PRD.md) and [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md).
2. Work only on the **first `Todo` task** in BUILD-PLAN. Don't add features or touch files outside the task. If something is unclear, stop and ask; never guess.
3. Never delete, move or rename a file unless the owner approved a list that names it.
4. **Never commit secrets** and never print secret values in docs, logs or chat. Refer to env variable names only.
5. **Never run destructive database commands** (drop, reset, truncate, rollback) against a remote Supabase project.
6. Every statement in the docs must come from the code or the owner. Mark anything unchecked as **UNVERIFIED**.
7. Before marking a task Done: `npm run build`, `npm run lint` and `npx tsc --noEmit` must pass (plus tests once they exist).
8. **Doc Update Protocol:** after every major change (feature, schema/migration, new dependency, structure change, architecture decision, behaviour-changing fix), in the same step as the code:
   - Update the affected sections of this file and add a Decision log row.
   - Update task status in `docs/BUILD-PLAN.md` and insert any newly discovered tasks in the right place.
   - Change `specs/PRD.md` only if scope or requirements changed, and only after the owner confirms.
