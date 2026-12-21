# Repository Audit

**Date:** 2026-11-17 · **Commit audited:** `de179ed` (main) · **Method:** static read of the repo + `npm install`, `tsc --noEmit`, `next lint`, `next build` on Windows 11 / Node 24.18 / npm 11.16.

Runtime caveat: `.env.local` holds placeholder keys only, so no page that reads Supabase was exercised. "Complete" below means complete in code; runtime behaviour is **UNVERIFIED** unless stated.

Changes made after the audit: planning material moved out of the project tree (see [AGENTS.md › Decision log](../AGENTS.md#decision-log)); `package-lock.json` restored to the committed version.

---

## 1. Stack

| Item            | Value                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | Next.js 14.2.35 (App Router), React 18                                                                                                    |
| Language        | TypeScript 5, `strict: true`, alias `@/* → src/*`                                                                                         |
| Styling         | Tailwind 3.4 + `@tailwindcss/typography`, framer-motion, lucide-react; fonts via `next/font/google` (Bricolage Grotesque, JetBrains Mono) |
| Backend         | Supabase: Auth, Postgres, Storage (`@supabase/ssr` 0.5, `@supabase/supabase-js` 2.112)                                                    |
| Integrations    | Razorpay (orders + webhook), Resend (email), Twilio (SMS/WhatsApp), Zod                                                                   |
| Package manager | npm (`package-lock.json`)                                                                                                                 |
| Scripts         | `dev`, `build`, `start`, `lint`. No `test`, `typecheck` or `format`                                                                       |
| Hosting         | Vercel (`vercel.json`); daily cron `GET /api/cron/memberships` at `30 3 * * *`                                                            |
| CI              | `.github/workflows/ci.yml` exists **outside** the git repo (in the parent folder), so it never runs                                       |

## 2. Structure

The git root is `homeserve-ai/`. Remote: `github.com/aaryanp-dotcom/HomeServe`, branch `main`, 20 commits.

| Path                   | Contents                                                                                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/middleware.ts`    | Per-IP rate limiting on POST routes; role gate for `/admin`, `/homeowner`, `/contractor`; admin TOTP (aal2) enforcement                                                                                                                |
| `src/app/`             | 188 files: 88 `page.tsx`, 53 `route.ts`. Portals: `admin/` (44 files), `homeowner/` (34), `contractor/` (10), `api/` (53)                                                                                                              |
| `src/components/`      | 84 files in 19 folders (`ui`, `home`, `arch`, `maintenance`, `themes`, `support`, `motion`, …)                                                                                                                                         |
| `src/lib/`             | 46 files: `supabase/{client,server,admin}`, per-domain modules (`maintenance`, `support`, `notifications`, `payments`, `razorpay`, `themes`, `blog`, `services`, `contractor-applications`), `api-auth.ts`, `rate-limit.ts`, `seo.tsx` |
| `src/types/`           | Shared types, Razorpay typings                                                                                                                                                                                                         |
| `supabase/migrations/` | `001`–`030` SQL migrations                                                                                                                                                                                                             |
| `supabase/seeds/`      | `001_services.sql`                                                                                                                                                                                                                     |
| `scripts/`             | `set-role.mjs` (create/promote admin and contractor accounts) + 3 one-off theme codegen scripts                                                                                                                                        |
| Root docs              | `README.md`, `DEPLOYMENT.md`, `INCIDENT_RESPONSE.md`, `DPA_INVESTIGATION.md`, `SUPABASE_AUDIT.md`                                                                                                                                      |

## 3. Features

| Area                 | Routes                                                      | Status                     | Notes                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home                 | `/`                                                         | Complete (render verified) | Hero, estimate widget, services index, themes carousel, process, before/after, FAQ, CTA                                                                |
| Services             | `/services`, `/services/[slug]`                             | Partial                    | Content from static `src/lib/services/data.ts`; admin edits the DB `services` table instead. Two sources of truth                                      |
| Projects gallery     | `/projects`                                                 | Partial                    | Hard-coded array with Unsplash stock images; no DB, no admin management                                                                                |
| Lead form            | `/get-started` → `POST /api/renovation-requests`            | Complete                   | Works without login, Zod-validated, rate-limited, writes `renovation_requests`                                                                         |
| Contact              | `/contact`                                                  | Complete                   | Links to `/get-started`; tel/mailto contact details are hard-coded                                                                                     |
| Estimate             | `/estimate`                                                 | Complete                   | `src/lib/estimate.ts`                                                                                                                                  |
| Themes               | `/themes`, `/themes/[slug]`                                 | Complete                   | 40 static themes (`src/lib/themes/data.ts`); anonymous save counter (`theme_saves`)                                                                    |
| Blog                 | `/blog`, `/blog/[slug]`                                     | Complete (static)          | 9 posts in `src/lib/blog/data.ts`                                                                                                                      |
| Maintenance (public) | `/maintenance`, `/maintenance/[slug]`, `/maintenance/plans` | Partial                    | Plans are unpriced, inactive drafts (admin page banner says so)                                                                                        |
| Locations            | `/locations/[city]`                                         | Complete                   | SEO landing pages for NCR cities                                                                                                                       |
| Info pages           | `/about`, `/how-it-works`, `/faqs`, `/careers`              | Complete                   | Careers has the contractor application form                                                                                                            |
| Legal                | `/privacy`, `/privacy/rights`, `/terms`, `/refund-policy`   | Complete                   | DPDP rights + erasure request                                                                                                                          |
| Auth                 | `/login`, `/signup`, `/forgot-password`, `/auth/*`          | Complete                   | Email/password + Google OAuth. Signup can only create homeowners                                                                                       |
| Admin portal         | 31 pages                                                    | Complete (UNVERIFIED)      | Leads → site visits → quotations → projects/bookings, milestones, payments, customers, maintenance, tickets, team, users, contractor applications, MFA |
| Homeowner portal     | 23 pages                                                    | Complete (UNVERIFIED)      | Requests, quotation accept, advance/milestone payments, projects, warranty, reviews, maintenance, membership, support, notifications                   |
| Contractor portal    | 7 pages                                                     | Complete (UNVERIFIED)      | Dashboard, jobs, visits, notifications, profile                                                                                                        |
| SEO assets           | `/opengraph-image`, `/icon`, `/apple-icon`                  | Broken (local build)       | See §6                                                                                                                                                 |

## 4. Supabase

Moved on 2026-11-23 to **[docs/DATABASE.md](DATABASE.md)**, the single source of truth for the database (tables, RLS, storage, auth, functions, live state). Findings from this audit that still apply are tracked there and in BUILD-PLAN (e.g. the 026 replay defect, T2.6).

## 5. Security

| #   | Finding                                                                                                                                                              | Severity        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| S1  | No secrets committed. `.env.local` is untracked and holds placeholders; no key-like strings anywhere in git history                                                  | OK              |
| S2  | `src/lib/supabase/admin.ts` has no `import 'server-only'` guard                                                                                                      | Medium          |
| S3  | RLS on all 32 tables                                                                                                                                                 | OK              |
| S4  | Rate limiter is an in-memory `Map` (`src/lib/rate-limit.ts`), so limits are per serverless instance                                                                  | Medium          |
| S5  | 14 API routes read request bodies without a Zod schema (manual checks + auth instead). `POST /api/quotations` stores client-computed totals without recomputing them | Low–Medium      |
| S6  | `avatars` bucket is public                                                                                                                                           | Low (by design) |
| S7  | CSP `script-src` includes `'unsafe-inline'`                                                                                                                          | Low             |
| S8  | Service-role client used in 58 files, so most authorization is app-level, not RLS                                                                                    | Medium (design) |
| S9  | A real Supabase project URL appears in a planning HTML report (now outside the project tree)                                                                         | Info            |
| S10 | `AUTH_SECRET` and `NEXT_PUBLIC_APP_NAME` exist in `.env.local` but no code reads them                                                                                | Info            |

Routes without a Zod schema: `admin/projects/photos`, `admin`, `maintenance/payments/verify`, `maintenance/requests/[id]/media`, `payments/milestone`, `payments`, `project-messages`, `project-updates`, `quotations`, `renovation-requests/[id]`, `services/[id]`, `site-visits`, `themes/[slug]/save`, `warranty-requests` (all under `src/app/api/`).

## 6. Health

| Check               | Result                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm install`       | OK. **19 vulnerabilities: 1 critical, 9 high, 9 moderate** (not yet analysed)                                                                                                                                                                                                                                                                                                                          |
| `tsc --noEmit`      | 0 errors                                                                                                                                                                                                                                                                                                                                                                                               |
| `next lint`         | 0 errors, 3 warnings (`react-hooks/exhaustive-deps`): `src/app/admin/projects/[id]/AdminProjectMessages.tsx:30`, `src/app/admin/projects/[id]/AdminProjectUpdates.tsx:64`, `src/app/homeowner/projects/[id]/ProjectMessagesSection.tsx:27`                                                                                                                                                             |
| `next build`        | **Fails.** Prerendering `/opengraph-image`, `/icon` and `/apple-icon` throws `TypeError: Invalid URL` at `fileURLToPath` in `next/dist/compiled/@vercel/og/index.node.js`. Seen on Windows + Node 24; behaviour on Linux + Node 22 is **UNVERIFIED**                                                                                                                                                   |
| Tests               | None (no test files, no runner)                                                                                                                                                                                                                                                                                                                                                                        |
| Unused dependencies | `@radix-ui/react-{avatar,dialog,dropdown-menu,label,select,separator,slot,tabs,toast}`, `react-hook-form`, `@hookform/resolvers`, `date-fns`                                                                                                                                                                                                                                                           |
| Dead code           | `src/components/motion/Magnetic.tsx` (never imported)                                                                                                                                                                                                                                                                                                                                                  |
| Duplicates          | Identical `MarkRead.tsx` in `src/app/homeowner/notifications/` and `src/app/contractor/notifications/`; possible overlap of `components/home/BeforeAfter.tsx` and `components/shared/BeforeAfterSlider.tsx` (UNVERIFIED); three auth-helper modules (`lib/api-auth.ts`, `lib/maintenance/auth.ts`, `lib/maintenance/page-auth.ts`); services seeded by both `seeds/001_services.sql` and migration 006 |
| Migration defect    | `016` and `026` both run `CREATE POLICY "admin_audit_log: admin select"` with no `DROP` before it, so replaying migrations on a fresh database fails at 026. Live database state is UNVERIFIED                                                                                                                                                                                                         |
| Inconsistency       | Dynamic route `params` typed as `Promise<…>` in 22 files and as a plain object in 20                                                                                                                                                                                                                                                                                                                   |
| Unchecked write     | `src/app/api/quotations/[id]/accept/route.ts` inserts milestones without checking the result, so a failed insert leaves a project with no milestones. Its no-schedule fallback is 30/40/30, while the catalogue-project trigger (`create_project_milestones`) uses 20/40/40                                                                                                                            |
| Stale docs          | `DEPLOYMENT.md` §1 and the old README list only migrations 001–004 and an SQL `UPDATE` for admin promotion (superseded by migration 018 + `set-role.mjs`)                                                                                                                                                                                                                                              |
| Tooling             | No Prettier, no Husky, no `.env.example` (only `.env.local.example`), no Node version pin (fixed afterwards: see Decision log)                                                                                                                                                                                                                                                                         |

## 7. Cleanup candidates

| Path                                                                                 | Reason                                                 |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `../.github/`                                                                        | CI outside the repo: move into `homeserve-ai/.github/` |
| `../.claude/`                                                                        | Empty                                                  |
| `../../__MACOSX/`, `**/.DS_Store`                                                    | macOS archive artifacts                                |
| `screenshot_*.png` (5, untracked)                                                    | QA screenshots                                         |
| `tsconfig.tsbuildinfo`                                                               | Build cache (gitignored)                               |
| `scripts/apply-theme-updates.js`, `generate-themes.js`, `verify-themes.js`           | One-off theme codegen, already applied                 |
| `DPA_INVESTIGATION.md`, `SUPABASE_AUDIT.md`, `INCIDENT_RESPONSE.md`, `DEPLOYMENT.md` | Consolidate under `docs/`                              |
| `src/components/motion/Magnetic.tsx`                                                 | Unused                                                 |
| One `MarkRead.tsx`                                                                   | Duplicate                                              |
| 12 unused npm packages                                                               | See §6                                                 |
| `supabase/seeds/001_services.sql` vs migration 006                                   | Duplicate seeding                                      |

## 8. Gaps against a production renovation site

| Need                                            | Status                                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Services pages                                  | Exist, but static and disconnected from DB `services`                                                        |
| Project gallery                                 | Stock photos only; no real portfolio or admin management                                                     |
| Quote/contact form + lead storage               | Exists (`/get-started` → `renovation_requests`)                                                              |
| Admin lead view                                 | Exists (`/admin/leads`)                                                                                      |
| Testimonials                                    | None on public pages (`reviews` is publicly readable when `published`)                                       |
| SEO                                             | Metadata, canonical URLs, sitemap, robots, JSON-LD, location pages exist; OG image and icons break the build |
| Analytics                                       | None                                                                                                         |
| Error monitoring                                | None (`console.*` only)                                                                                      |
| Tests                                           | None                                                                                                         |
| Working CI                                      | No (workflow outside the repo)                                                                               |
| Distributed rate limiting                       | No                                                                                                           |
| Real business content                           | Maintenance plans unpriced; whether contact details and project content are real is UNVERIFIED               |
| WhatsApp click-to-chat, maps / business listing | Not found                                                                                                    |

## 9. Schema (column level)

Moved on 2026-11-23 to **[docs/DATABASE.md §13](DATABASE.md#13-reference-column-level)** (enums, functions and triggers, and every table with columns, keys, indexes and RLS policies, regenerated from migrations 001–032).

## 10. Legacy name "HomeServe AI"

> **Superseded 2026-11-29:** the product is now **Renozo**. This section is the 2026-11-17 snapshot; the current list is AGENTS.md known issue 13.

The product is **HomeServe** (owner, 2026-11-17). The legacy name was replaced in the docs and in the `package.json` / `package-lock.json` `name` field. Remaining occurrences, found 2026-11-17 and **not yet changed** (BUILD-PLAN T4.7):

| Location                                                                            | Text                                                                           | Kind                                                                                                                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/homeowner/HomeownerMilestonePayment.tsx:46`                         | `name: 'HomeServe AI'` in the Razorpay checkout options                        | **User-visible** (payment modal)                                                                                                                                     |
| `.env.local.example:21` (and local `.env.local`)                                    | `RESEND_FROM_NAME` value                                                       | **User-visible** (email sender name) once copied into real env                                                                                                       |
| `.env.local.example:20`                                                             | `RESEND_FROM_EMAIL` uses domain `homeserveai.com`                              | **Identifier** (sender domain; must match a verified Resend domain)                                                                                                  |
| `.env.local.example:31` (and `.env.local:44`)                                       | `NEXT_PUBLIC_APP_NAME` value                                                   | Identifier, but no code reads it                                                                                                                                     |
| `.env.local.example:2`, `.env.local:2`                                              | Header comment                                                                 | Comment                                                                                                                                                              |
| `next.config.js:20`                                                                 | Example domain `homeserveai.com` in a comment                                  | Comment                                                                                                                                                              |
| `src/app/globals.css:6`, `src/types/index.ts:2`                                     | Header comments                                                                | Comment                                                                                                                                                              |
| `supabase/migrations/001_initial_schema.sql:2`, `supabase/seeds/001_services.sql:2` | Header comments                                                                | Comment (001 is an applied migration: leave unchanged)                                                                                                               |
| Repo folder `homeserve-ai/`                                                         | Folder name                                                                    | **Identifier**: rename proposed in Phase 3                                                                                                                           |
| `DEPLOYMENT.md:87, 95, 197, 211, 220`                                               | Vercel "Root Directory" `homeserve-ai`, `cd homeserve-ai`, folder tree         | Identifier (paths). The Vercel root-directory instruction conflicts with the repo layout, since the folder _is_ the git root (UNVERIFIED against the Vercel project) |
| `../.github/workflows/ci.yml` (outside repo)                                        | `working-directory: homeserve-ai`; `NEXT_PUBLIC_APP_URL: https://homeserve.ai` | Identifier (resolved by T1.4)                                                                                                                                        |

No page title, metadata or email template contains "HomeServe AI"; they already use "HomeServe".
