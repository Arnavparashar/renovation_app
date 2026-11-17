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

### 4.1 Overview

- **32 tables (`admin_audit_log` is created in both 016 and 026). RLS is enabled on every one** (column-level detail in §9).
- **Migration 005 drops every existing policy and rewrites them.** The permissive `TRUE` policies in 001/002 therefore no longer apply.
- **Public read:** published `reviews` only (`USING (published OR own OR admin)`, migration 015).
- **Deny-all by design:** `theme_saves` has RLS on and no policies, so it's reached only through the service role.
- **Helper functions** (schema `private`): `is_admin()`, `is_privileged()`, `is_assigned_technician()`, `is_service_context()`, `current_user_role()`.
- **Storage buckets:**

  | Bucket              | Public  | Limit | Access                                                            |
  | ------------------- | ------- | ----- | ----------------------------------------------------------------- |
  | `avatars`           | **yes** | 2 MB  | Images; writes limited to the owner's `{uid}/` folder             |
  | `project-media`     | no      | 15 MB | Admin manages; homeowners read files for their own bookings (027) |
  | `lead-attachments`  | no      | 10 MB | Admin only                                                        |
  | `maintenance-media` | no      | 8 MB  | Owner/admin read; admin manages                                   |

- **Auth:** email/password and Google OAuth. The `handle_new_user` trigger always creates a `homeowner` profile (018). Admin and contractor accounts are made with `scripts/set-role.mjs` (service role). Admin routes need TOTP at aal2 (middleware + 026).
- **Edge functions:** none. **`supabase/config.toml`:** absent.
- **Scheduled jobs:** the Vercel cron calls `roll_memberships` via `/api/cron/memberships`. `enforce_retention_schedule()` (029) is meant to be scheduled with pg_cron, but the migration says not to schedule it until retention periods are confirmed.
- **Clients:**

  | File                         | Key            | Used by                                                   |
  | ---------------------------- | -------------- | --------------------------------------------------------- |
  | `src/lib/supabase/client.ts` | anon           | Browser                                                   |
  | `src/lib/supabase/server.ts` | anon + cookies | Server components, route handlers, middleware             |
  | `src/lib/supabase/admin.ts`  | service role   | 58 server files. None are client components. Bypasses RLS |

### 4.2 Functions and triggers

**Functions:** `create_project_milestones`, `current_user_role`, `enforce_retention_schedule`, `execute_erasure`, `fail_payment`, `fail_maintenance_payment`, `generate_*_number` (booking, erasure, maintenance request, quotation, request, support ticket), `guard_contractor_profiles`, `guard_quotations`, `guard_user_profiles`, `handle_new_user`, `recalculate_request_charges`, `refund_payment`, `refund_maintenance_payment`, `refund_maintenance_payment_by_order`, `roll_memberships`, `settle_payment`, `settle_maintenance_payment`, `theme_save_count`, `theme_save_counts`, `update_contractor_stats`, `update_updated_at`.

EXECUTE is revoked from `PUBLIC`/`anon`/`authenticated` on the payment, refund, erasure, retention and theme-count functions.

**Triggers:**

- `on_auth_user_created` (auth.users → profile)
- `auto_create_milestones` (bookings)
- `on_review_inserted` (contractor stats)
- `guard_*` on `user_profiles`, `contractor_profiles` and `quotations`
- number generators on `bookings`, `renovation_requests`, `quotations`, `maintenance_requests`, `support_tickets` and `erasure_requests`
- `*_updated_at` on 17 tables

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

Generated by replaying `CREATE TABLE` / `ALTER TABLE … ADD|DROP|RENAME COLUMN` across migrations 001–030 in order. `[+NNN]` marks a column or constraint added by a later migration. Constraint text is truncated at 120 characters; the migrations are authoritative.

### 9.1 Enum types

| Type                            | Values                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_role`                     | homeowner, contractor, admin                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `contractor_type`               | employed, marketplace                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `booking_type`                  | instant, project                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `booking_status`                | pending, payment_pending, confirmed, assigned, in_progress, milestone_1_done, milestone_2_done, completed, cancelled, refunded                                                                                                                                                                                                                                                                                                                                      |
| `milestone_status`              | pending, in_progress, completed, approved                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `payment_status`                | created, authorized, captured, failed, refunded                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `payment_type`                  | booking_full, milestone_1, milestone_2, milestone_3                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `notification_channel`          | email, sms, whatsapp                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `notification_event`            | booking_created, booking_confirmed, booking_assigned, booking_started, milestone_completed, milestone_payment_due, booking_completed, booking_cancelled, payment_received, payment_failed, + maintenance_request_received, maintenance_request_confirmed, maintenance_visit_scheduled, maintenance_completed, maintenance_payment_received, membership_purchased, membership_renewal_reminder, membership_expiry_notice, warranty_update, technician_visit_assigned |
| `service_category`              | Plumbing, Electrical, Carpentry, Painting, Civil Work, Interior Design, Modular Kitchen, Home Cleaning, Pest Control, False Ceiling, Flooring, Waterproofing, AC Repair, Appliance Repair, Deep Cleaning, Bathroom Remodeling, Kitchen Remodeling, CCTV Installation, Solar Installation, Smart Home, Gardening & Landscaping, Custom Furniture                                                                                                                     |
| `price_unit`                    | fixed, per_sqft, per_hour, per_unit                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `lead_status`                   | new, contacted, qualified, site_visit_scheduled, site_visit_completed, quote_preparation, quote_sent, negotiation, won, lost                                                                                                                                                                                                                                                                                                                                        |
| `property_type`                 | 1BHK, 2BHK, 3BHK, 4BHK, Villa, Independent House, Other                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ncr_city`                      | Delhi, Noida, Greater Noida, Ghaziabad, Gurugram, Faridabad, Other                                                                                                                                                                                                                                                                                                                                                                                                  |
| `renovation_scope`              | full_home, kitchen, bathroom, living_room, bedroom, painting, flooring, false_ceiling, electrical, plumbing, carpentry, civil_work, other                                                                                                                                                                                                                                                                                                                           |
| `budget_range`                  | under_5L, 5_10L, 10_20L, 20_30L, 30L_plus, not_sure                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `timeline_preference`           | immediately, within_1_month, 1_3_months, 3_6_months, just_exploring                                                                                                                                                                                                                                                                                                                                                                                                 |
| `site_visit_status`             | requested, scheduled, completed, rescheduled, cancelled                                                                                                                                                                                                                                                                                                                                                                                                             |
| `quotation_status`              | draft, sent, viewed, accepted, rejected, revision_requested, expired                                                                                                                                                                                                                                                                                                                                                                                                |
| `warranty_request_status`       | new, under_review, site_visit_required, in_progress, resolved, closed                                                                                                                                                                                                                                                                                                                                                                                               |
| `update_category`               | before, progress, milestone, completion, general                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `message_sender`                | homeowner, homeserve                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `maintenance_category`          | plumbing, electrical, carpentry, ac_servicing, appliance_servicing, pest_control, deep_cleaning, painting_touchups, waterproofing_inspection, bathroom_maintenance, kitchen_maintenance, home_inspection                                                                                                                                                                                                                                                            |
| `maintenance_request_status`    | requested, confirmed, scheduled, visit_underway, in_progress, completed, customer_confirmed, closed, cancelled                                                                                                                                                                                                                                                                                                                                                      |
| `maintenance_visit_status`      | scheduled, completed, missed, rescheduled, cancelled                                                                                                                                                                                                                                                                                                                                                                                                                |
| `membership_status`             | pending_payment, active, upcoming, expired, cancelled                                                                                                                                                                                                                                                                                                                                                                                                               |
| `maintenance_emergency_support` | none, guidance_only, priority_response                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `support_ticket_status`         | open, in_progress, resolved, closed                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `support_ticket_category`       | general, renovation, maintenance, billing, account, other                                                                                                                                                                                                                                                                                                                                                                                                           |
| `erasure_request_status`        | pending, in_review, approved, executing, completed, rejected                                                                                                                                                                                                                                                                                                                                                                                                        |
| `contractor_application_status` | pending, approved, rejected                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### 9.2 Final policy set (after 005 rewrite)

Pattern for most tables: one `select` policy (owner / assigned / admin), with insert/update/delete restricted to admin. Exceptions:

| Table                                                                     | Non-admin write policies                                          |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `user_profiles`                                                           | `insert own`, `update` (guarded by trigger `guard_user_profiles`) |
| `contractor_profiles`                                                     | `insert`, `update` (guarded by `guard_contractor_profiles`)       |
| `quotations`                                                              | `update` (homeowner accept/reject; guarded by `guard_quotations`) |
| `warranty_requests`                                                       | `insert`                                                          |
| `project_messages`                                                        | `insert`                                                          |
| `customer_properties`                                                     | `insert own`, `update own`, `delete own`                          |
| `maintenance_visits`, `maintenance_requests`, `maintenance_request_media` | extra `technician select` (021/024)                               |
| `admin_audit_log`                                                         | admin select/insert only; append-only (no update/delete)          |
| `erasure_requests`                                                        | `customer select`; admin all                                      |
| `project_photos`, `erasure_audit_log`, `contractor_applications`          | admin all (+ homeowner read on `project_photos`)                  |
| `theme_saves`                                                             | none (service role only)                                          |

### 9.3 Tables

Also note: `ALTER COLUMN`/`DROP CONSTRAINT` changes are applied, and unique/other indexes created with `CREATE INDEX` are not listed.

#### user_profiles (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE
- role: user_role NOT NULL DEFAULT 'homeowner'
- full_name: TEXT NOT NULL
- phone: TEXT
- avatar_url: TEXT
- city: TEXT
- state: TEXT
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- email: TEXT [+003]
- retain_until: DATE [+029]

#### contractor_profiles (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE
- contractor_type: contractor_type NOT NULL DEFAULT 'marketplace'
- specializations: service_category[] NOT NULL DEFAULT '{}'
- experience_years: INTEGER NOT NULL DEFAULT 0
- bio: TEXT
- is_verified: BOOLEAN NOT NULL DEFAULT FALSE
- is_available: BOOLEAN NOT NULL DEFAULT TRUE
- rating: NUMERIC(3,2) NOT NULL DEFAULT 0
- total_jobs: INTEGER NOT NULL DEFAULT 0
- city: TEXT
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- constraints: contractor_profiles_user_profile_fkey FOREIGN KEY (user_id) REFERENCES public.user_profiles(user_id) [+019]

#### services (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- category: service_category NOT NULL
- name: TEXT NOT NULL
- description: TEXT NOT NULL
- base_price: NUMERIC(12,2) NOT NULL DEFAULT 0
- price_unit: price_unit NOT NULL DEFAULT 'fixed'
- min_duration_hours: NUMERIC(5,2) NOT NULL DEFAULT 1
- max_duration_hours: NUMERIC(5,2) NOT NULL DEFAULT 8
- image_url: TEXT
- is_active: BOOLEAN NOT NULL DEFAULT TRUE
- sort_order: INTEGER NOT NULL DEFAULT 0
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- constraints: services_category_name_key UNIQUE (category, name) [+006]

#### bookings (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_number: TEXT NOT NULL UNIQUE
- homeowner_id: UUID NOT NULL REFERENCES auth.users(id)
- contractor_id: UUID REFERENCES auth.users(id)
- service_id: UUID REFERENCES services(id) [nullable 003]
- service_category: service_category NOT NULL
- booking_type: booking_type NOT NULL DEFAULT 'instant'
- status: booking_status NOT NULL DEFAULT 'pending'
- description: TEXT NOT NULL
- address: TEXT NOT NULL
- city: TEXT NOT NULL
- scheduled_date: DATE NOT NULL
- scheduled_time: TIME NOT NULL
- total_amount: NUMERIC(12,2) NOT NULL
- paid_amount: NUMERIC(12,2) NOT NULL DEFAULT 0
- razorpay_order_id: TEXT
- razorpay_payment_id: TEXT
- admin_notes: TEXT
- cancellation_reason: TEXT
- cancelled_at: TIMESTAMPTZ
- completed_at: TIMESTAMPTZ
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- request_id: UUID REFERENCES renovation_requests(id) [+003]
- quotation_id: UUID REFERENCES quotations(id) [+003]
- project_title: TEXT [+003]
- area_sqft: NUMERIC(10,2) CHECK (area_sqft IS NULL OR (area_sqft > 0 AND area_sqft <= 100000)) [+008]
- handover_date: DATE [+015]
- warranty_months: INTEGER CHECK (warranty_months IS NULL OR warranty_months BETWEEN 1 AND 600) [+015]
- warranty_terms: TEXT [+015]
- retain_until: DATE [+029]
- constraints: bookings_amounts_nonneg CHECK (total_amount >= 0 AND paid_amount >= 0) [+005] | bookings_homeowner_profile_fkey FOREIGN KEY (homeowner_id) REFERENCES public.user_profiles(user_id) [+019] | bookings_contractor_profile_fkey FOREIGN KEY (contractor_id) REFERENCES public.user_profiles(user_id) [+019]

#### milestones (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
- milestone_number: SMALLINT NOT NULL [check dropped 003]
- title: TEXT NOT NULL
- description: TEXT
- percentage: SMALLINT NOT NULL [check dropped 003]
- amount: NUMERIC(12,2) NOT NULL
- status: milestone_status NOT NULL DEFAULT 'pending'
- completed_at: TIMESTAMPTZ
- approved_at: TIMESTAMPTZ
- notes: TEXT
- constraints: UNIQUE(booking_id, milestone_number) | milestones_amount_nonneg CHECK (amount >= 0) [+005]

#### payments (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID NOT NULL REFERENCES bookings(id)
- milestone_id: UUID REFERENCES milestones(id)
- razorpay_order_id: TEXT NOT NULL UNIQUE
- razorpay_payment_id: TEXT
- amount: NUMERIC(12,2) NOT NULL
- currency: TEXT NOT NULL DEFAULT 'INR'
- status: payment_status NOT NULL DEFAULT 'created'
- payment_type: payment_type NOT NULL
- razorpay_signature: TEXT
- raw_webhook_payload: JSONB
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- constraints: payments_amount_positive CHECK (amount > 0) [+005]

#### notification_logs (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- booking_id: UUID REFERENCES bookings(id)
- event: notification_event NOT NULL
- channel: notification_channel NOT NULL
- recipient: TEXT NOT NULL
- status: TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed'))
- provider_id: TEXT
- error: TEXT
- sent_at: TIMESTAMPTZ
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- read_at: TIMESTAMPTZ [+005]
- reference_type: TEXT [+015]
- reference_id: UUID [+015]

#### reviews (001_initial_schema.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID REFERENCES bookings(id) [nullable + UNIQUE dropped 015; unique index (booking_id, homeowner_id)]
- homeowner_id: UUID NOT NULL REFERENCES auth.users(id)
- contractor_id: UUID REFERENCES auth.users(id) [nullable 015]
- rating: SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5)
- comment: TEXT
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- maintenance_request_id: UUID REFERENCES maintenance_requests(id) ON DELETE CASCADE [+015]
- subject_type: TEXT NOT NULL DEFAULT 'project' CHECK (subject_type IN ('project', 'maintenance')) [+015]
- published: BOOLEAN NOT NULL DEFAULT TRUE [+015]
- constraints: reviews_subject_check CHECK ( (subject_type = 'project' AND booking_id IS NOT NULL AND maintenance_request_id IS NULL) O

#### renovation_requests (002_renovation_requests.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_number: TEXT NOT NULL UNIQUE
- city: ncr_city NOT NULL
- locality: TEXT NOT NULL
- property_type: property_type NOT NULL
- bhk: TEXT
- approximate_area: TEXT
- is_new_property: BOOLEAN NOT NULL DEFAULT FALSE
- scope: renovation_scope[] NOT NULL DEFAULT '{}'
- scope_other: TEXT
- budget_range: budget_range
- timeline_preference: timeline_preference
- full_name: TEXT NOT NULL
- mobile: TEXT NOT NULL
- email: TEXT
- preferred_contact_time: TEXT
- notes: TEXT
- inspiration_theme: TEXT
- attachment_urls: TEXT[] NOT NULL DEFAULT '{}'
- status: lead_status NOT NULL DEFAULT 'new'
- assigned_to: UUID REFERENCES auth.users(id)
- admin_notes: TEXT
- user_id: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- contacted_at: TIMESTAMPTZ
- won_at: TIMESTAMPTZ
- lost_at: TIMESTAMPTZ
- lost_reason: TEXT
- carpet_area_sqft: NUMERIC(10,2) CHECK (carpet_area_sqft IS NULL OR (carpet_area_sqft > 0 AND carpet_area_sqft <= 100000)) [+008]
- size_input_mode: TEXT CHECK (size_input_mode IS NULL OR size_input_mode IN ('bhk_preset', 'total_area', 'room_wise')) [+008]
- rooms_detail: JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rooms_detail) = 'array') [+008]
- estimate_low: NUMERIC(12,2) CHECK (estimate_low IS NULL OR estimate_low >= 0) [+008]
- estimate_high: NUMERIC(12,2) CHECK (estimate_high IS NULL OR estimate_high >= 0) [+008]
- retain_until: DATE [+029]

#### site_visits (002_renovation_requests.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_id: UUID NOT NULL REFERENCES renovation_requests(id)
- scheduled_date: DATE
- scheduled_time: TIME
- address: TEXT
- assigned_to: UUID REFERENCES auth.users(id)
- status: site_visit_status NOT NULL DEFAULT 'requested'
- measurements: JSONB
- site_notes: TEXT
- scope_confirmed: TEXT
- estimated_duration: TEXT
- photo_urls: TEXT[] NOT NULL DEFAULT '{}'
- rescheduled_reason: TEXT
- cancellation_reason: TEXT
- completed_at: TIMESTAMPTZ
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- measured_area_sqft: NUMERIC(10,2) CHECK (measured_area_sqft IS NULL OR (measured_area_sqft > 0 AND measured_area_sqft <= 100000)) [+008]
- measured_rooms: JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(measured_rooms) = 'array') [+008]

#### quotations (002_renovation_requests.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- quotation_number: TEXT NOT NULL UNIQUE
- request_id: UUID NOT NULL REFERENCES renovation_requests(id)
- site_visit_id: UUID REFERENCES site_visits(id)
- customer_name: TEXT NOT NULL
- customer_mobile: TEXT NOT NULL
- customer_email: TEXT
- project_address: TEXT NOT NULL
- project_title: TEXT NOT NULL
- project_scope: TEXT
- line_items: JSONB NOT NULL DEFAULT '[]'
- subtotal: NUMERIC(12,2) NOT NULL DEFAULT 0
- gst_rate: NUMERIC(5,2) NOT NULL DEFAULT 18
- gst_amount: NUMERIC(12,2) NOT NULL DEFAULT 0
- discount_amount: NUMERIC(12,2) NOT NULL DEFAULT 0
- total_amount: NUMERIC(12,2) NOT NULL DEFAULT 0
- payment_schedule: JSONB NOT NULL DEFAULT '[]'
- status: quotation_status NOT NULL DEFAULT 'draft'
- validity_days: INTEGER NOT NULL DEFAULT 30
- terms_and_conditions: TEXT
- notes: TEXT
- accepted_at: TIMESTAMPTZ
- rejected_at: TIMESTAMPTZ
- rejection_reason: TEXT
- created_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- sent_at: TIMESTAMPTZ
- viewed_at: TIMESTAMPTZ
- project_area_sqft: NUMERIC(10,2) CHECK (project_area_sqft IS NULL OR (project_area_sqft > 0 AND project_area_sqft <= 100000)) [+008]

#### warranty_requests (002_renovation_requests.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID REFERENCES bookings(id)
- quotation_id: UUID REFERENCES quotations(id)
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- issue_category: TEXT NOT NULL
- description: TEXT NOT NULL
- photo_urls: TEXT[] NOT NULL DEFAULT '{}'
- preferred_visit_time: TEXT
- status: warranty_request_status NOT NULL DEFAULT 'new'
- admin_notes: TEXT
- resolution_notes: TEXT
- resolved_at: TIMESTAMPTZ
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### project_updates (004_project_updates.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
- category: update_category NOT NULL DEFAULT 'progress'
- title: TEXT
- description: TEXT
- photo_urls: TEXT[] NOT NULL DEFAULT '{}'
- created_by: UUID REFERENCES auth.users(id)
- is_public: BOOLEAN NOT NULL DEFAULT TRUE
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### project_messages (004_project_updates.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
- sender: message_sender NOT NULL
- sender_id: UUID NOT NULL REFERENCES auth.users(id)
- body: TEXT
- attachment_urls: TEXT[] NOT NULL DEFAULT '{}'
- is_read: BOOLEAN NOT NULL DEFAULT FALSE
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### customer_properties (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
- label: TEXT NOT NULL DEFAULT 'My home'
- address_line: TEXT NOT NULL
- locality: TEXT
- city: TEXT NOT NULL CHECK (city IN ('Delhi', 'Noida', 'Greater Noida', 'Ghaziabad', 'Gurugram', 'Faridabad'))
- pincode: TEXT CHECK (pincode IS NULL OR pincode ~ '^[0-9]{6}$')
- property_type: TEXT
- area_sqft: NUMERIC(10,2) CHECK (area_sqft IS NULL OR (area_sqft > 0 AND area_sqft <= 100000))
- booking_id: UUID REFERENCES bookings(id) ON DELETE SET NULL
- is_default: BOOLEAN NOT NULL DEFAULT FALSE
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### maintenance_services (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- slug: TEXT NOT NULL UNIQUE
- category: maintenance_category NOT NULL
- name: TEXT NOT NULL
- summary: TEXT NOT NULL
- description: TEXT NOT NULL
- inclusions: TEXT[] NOT NULL DEFAULT '{}'
- exclusions: TEXT[] NOT NULL DEFAULT '{}'
- indicative_price_from: NUMERIC(12,2) CHECK (indicative_price_from IS NULL OR indicative_price_from >= 0)
- indicative_price_to: NUMERIC(12,2) CHECK (indicative_price_to IS NULL OR indicative_price_to >= 0)
- price_unit: TEXT NOT NULL DEFAULT 'per_visit' CHECK (price_unit IN ('per_visit', 'per_unit', 'per_sqft', 'on_inspection'))
- price_note: TEXT
- photos_helpful: BOOLEAN NOT NULL DEFAULT TRUE
- membership_eligible: BOOLEAN NOT NULL DEFAULT TRUE
- is_active: BOOLEAN NOT NULL DEFAULT TRUE
- sort_order: INTEGER NOT NULL DEFAULT 0
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- constraints: CHECK (indicative_price_to IS NULL OR indicative_price_from IS NULL OR indicative_price_to >= indicative_price_from)

#### maintenance_plans (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- code: TEXT NOT NULL UNIQUE
- name: TEXT NOT NULL
- tagline: TEXT
- description: TEXT NOT NULL DEFAULT ''
- annual_price: NUMERIC(12,2) CHECK (annual_price IS NULL OR annual_price >= 0)
- monthly_price: NUMERIC(12,2) CHECK (monthly_price IS NULL OR monthly_price >= 0)
- term_months: INTEGER NOT NULL DEFAULT 12 CHECK (term_months BETWEEN 1 AND 36)
- included_visits: INTEGER NOT NULL DEFAULT 0 CHECK (included_visits >= 0)
- inspection_frequency_per_year: INTEGER NOT NULL DEFAULT 0 CHECK (inspection_frequency_per_year BETWEEN 0 AND 12)
- discount_percent: NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100)
- service_credit_amount: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (service_credit_amount >= 0)
- max_benefit_per_service: NUMERIC(12,2) CHECK (max_benefit_per_service IS NULL OR max_benefit_per_service >= 0)
- max_annual_benefit: NUMERIC(12,2) CHECK (max_annual_benefit IS NULL OR max_annual_benefit >= 0)
- eligible_categories: maintenance_category[] NOT NULL DEFAULT '{}'
- labour_included: BOOLEAN NOT NULL DEFAULT FALSE
- parts_included: BOOLEAN NOT NULL DEFAULT FALSE
- priority_booking: BOOLEAN NOT NULL DEFAULT FALSE
- priority_support: BOOLEAN NOT NULL DEFAULT FALSE
- emergency_support: maintenance_emergency_support NOT NULL DEFAULT 'none'
- emergency_notes: TEXT
- benefits: TEXT[] NOT NULL DEFAULT '{}'
- exclusions: TEXT[] NOT NULL DEFAULT '{}'
- eligibility_notes: TEXT
- requires_homeserve_project: BOOLEAN NOT NULL DEFAULT FALSE
- is_active: BOOLEAN NOT NULL DEFAULT FALSE
- sort_order: INTEGER NOT NULL DEFAULT 0
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### maintenance_subscriptions (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- plan_id: UUID NOT NULL REFERENCES maintenance_plans(id)
- property_id: UUID NOT NULL REFERENCES customer_properties(id)
- status: membership_status NOT NULL DEFAULT 'pending_payment'
- plan_snapshot: JSONB NOT NULL
- price_paid: NUMERIC(12,2) NOT NULL CHECK (price_paid >= 0)
- start_date: DATE
- end_date: DATE
- renewed_from_id: UUID REFERENCES maintenance_subscriptions(id)
- cancel_at_period_end: BOOLEAN NOT NULL DEFAULT FALSE
- cancelled_at: TIMESTAMPTZ
- cancellation_reason: TEXT
- renewal_reminder_sent_at: TIMESTAMPTZ
- expiry_notice_sent_at: TIMESTAMPTZ
- razorpay_subscription_id: TEXT
- created_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### maintenance_requests (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_number: TEXT NOT NULL UNIQUE
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- service_id: UUID NOT NULL REFERENCES maintenance_services(id)
- category: maintenance_category NOT NULL
- property_id: UUID NOT NULL REFERENCES customer_properties(id)
- address_snapshot: TEXT NOT NULL
- city: TEXT NOT NULL
- booking_id: UUID REFERENCES bookings(id) ON DELETE SET NULL
- subscription_id: UUID REFERENCES maintenance_subscriptions(id)
- status: maintenance_request_status NOT NULL DEFAULT 'requested'
- urgency: TEXT NOT NULL DEFAULT 'routine' CHECK (urgency IN ('routine', 'urgent'))
- description: TEXT NOT NULL
- preferred_date: DATE
- preferred_slot: TEXT CHECK (preferred_slot IS NULL OR preferred_slot IN ('morning', 'afternoon', 'evening', 'any'))
- assigned_to: UUID REFERENCES auth.users(id)
- team_label: TEXT
- visit_fee: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (visit_fee >= 0)
- labour_charge: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (labour_charge >= 0)
- materials_cost: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (materials_cost >= 0)
- materials: JSONB NOT NULL DEFAULT '[]'
- membership_discount: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (membership_discount >= 0)
- membership_credit_used: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (membership_credit_used >= 0)
- amount_due: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_due >= 0)
- payment_status: TEXT NOT NULL DEFAULT 'not_required' CHECK (payment_status IN ('not_required', 'pending', 'paid', 'waived'))
- paid_at: TIMESTAMPTZ
- completion_summary: TEXT
- confirmed_at: TIMESTAMPTZ
- completed_at: TIMESTAMPTZ
- customer_confirmed_at: TIMESTAMPTZ
- closed_at: TIMESTAMPTZ
- cancelled_at: TIMESTAMPTZ
- cancellation_reason: TEXT
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- retain_until: DATE [+029]

#### maintenance_visits (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_id: UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE
- scheduled_date: DATE NOT NULL
- time_window: TEXT NOT NULL DEFAULT 'any' CHECK (time_window IN ('morning', 'afternoon', 'evening', 'any'))
- status: maintenance_visit_status NOT NULL DEFAULT 'scheduled'
- notes: TEXT
- completed_at: TIMESTAMPTZ
- created_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- technician_id: UUID REFERENCES auth.users(id) [+021]

#### maintenance_request_events (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_id: UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE
- actor_id: UUID REFERENCES auth.users(id)
- actor_role: TEXT NOT NULL CHECK (actor_role IN ('customer', 'homeserve', 'system'))
- event_type: TEXT NOT NULL CHECK (event_type IN ( 'created', 'status_change', 'message', 'note', 'assignment', 'visit', 'charges', 'materials', 'benefit', 'payment', 'media'
- from_status: maintenance_request_status
- to_status: maintenance_request_status
- body: TEXT
- visible_to_customer: BOOLEAN NOT NULL DEFAULT TRUE
- metadata: JSONB NOT NULL DEFAULT '{}'
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### maintenance_request_media (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_id: UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE
- storage_path: TEXT NOT NULL UNIQUE
- kind: TEXT NOT NULL DEFAULT 'customer_photo' CHECK (kind IN ('customer_photo', 'before', 'after', 'completion'))
- caption: TEXT
- visible_to_customer: BOOLEAN NOT NULL DEFAULT TRUE
- uploaded_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### subscription_usage (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- subscription_id: UUID NOT NULL REFERENCES maintenance_subscriptions(id) ON DELETE CASCADE
- request_id: UUID REFERENCES maintenance_requests(id) ON DELETE CASCADE
- usage_type: TEXT NOT NULL CHECK (usage_type IN ('visit', 'inspection', 'discount', 'credit', 'visit_coverage'))
- category: maintenance_category
- quantity: INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0)
- amount: NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0)
- note: TEXT
- created_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### maintenance_payments (011_maintenance_core.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- kind: TEXT NOT NULL CHECK (kind IN ('membership', 'request_charge'))
- subscription_id: UUID REFERENCES maintenance_subscriptions(id)
- request_id: UUID REFERENCES maintenance_requests(id)
- razorpay_order_id: TEXT NOT NULL UNIQUE
- razorpay_payment_id: TEXT
- razorpay_signature: TEXT
- amount: NUMERIC(12,2) NOT NULL CHECK (amount > 0)
- currency: TEXT NOT NULL DEFAULT 'INR'
- status: payment_status NOT NULL DEFAULT 'created'
- description: TEXT
- raw_webhook_payload: JSONB
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- method: TEXT NOT NULL DEFAULT 'razorpay' CHECK (method IN ('razorpay', 'offline')) [+016]
- reference: TEXT [+016]
- recorded_by: UUID REFERENCES auth.users(id) [+016]
- constraints: CHECK ((kind = 'membership' AND subscription_id IS NOT NULL AND request_id IS NULL) OR (kind = 'request_charge' AND requ

#### admin_audit_log (016_maintenance_completion.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- actor_id: UUID REFERENCES auth.users(id)
- action: TEXT NOT NULL
- entity_type: TEXT NOT NULL
- entity_id: UUID
- summary: TEXT NOT NULL
- details: JSONB NOT NULL DEFAULT '{}'
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### theme_saves (020_theme_saves.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- theme_slug: TEXT NOT NULL
- device_id: UUID NOT NULL
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- constraints: UNIQUE (theme_slug, device_id)

#### support_tickets (022_support_tickets.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- ticket_number: TEXT NOT NULL UNIQUE
- user_id: UUID REFERENCES auth.users(id)
- name: TEXT NOT NULL
- email: TEXT NOT NULL
- phone: TEXT
- subject: TEXT NOT NULL
- category: support_ticket_category NOT NULL DEFAULT 'general'
- status: support_ticket_status NOT NULL DEFAULT 'open'
- source: TEXT NOT NULL DEFAULT 'contact_form' CHECK (source IN ('contact_form', 'dashboard'))
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- updated_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- resolved_at: TIMESTAMPTZ
- retain_until: DATE [+029]

#### support_ticket_messages (022_support_tickets.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- ticket_id: UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE
- sender_role: TEXT NOT NULL CHECK (sender_role IN ('customer', 'homeserve'))
- body: TEXT NOT NULL
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### project_photos (027_project_photos.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- booking_id: UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
- update_id: UUID REFERENCES project_updates(id) ON DELETE SET NULL
- storage_path: TEXT NOT NULL UNIQUE
- kind: TEXT NOT NULL DEFAULT 'progress' CHECK (kind IN ('before', 'progress', 'milestone', 'after', 'completion'))
- caption: TEXT
- visible_to_customer: BOOLEAN NOT NULL DEFAULT TRUE
- uploaded_by: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### erasure_requests (028_data_erasure.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_number: TEXT NOT NULL UNIQUE
- user_id: UUID NOT NULL REFERENCES auth.users(id)
- email_at_request: TEXT NOT NULL
- name_at_request: TEXT NOT NULL
- status: erasure_request_status NOT NULL DEFAULT 'pending'
- customer_notes: TEXT
- admin_notes: TEXT
- rejection_reason: TEXT
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- reviewed_at: TIMESTAMPTZ
- reviewed_by: UUID REFERENCES auth.users(id)
- approved_at: TIMESTAMPTZ
- approved_by: UUID REFERENCES auth.users(id)
- executed_at: TIMESTAMPTZ
- executed_by: UUID REFERENCES auth.users(id)
- completed_at: TIMESTAMPTZ
- deletion_summary: JSONB
- constraints: CONSTRAINT one_active_per_user UNIQUE NULLS NOT DISTINCT (user_id, status)

#### erasure_audit_log (028_data_erasure.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- request_id: UUID NOT NULL REFERENCES erasure_requests(id) ON DELETE CASCADE
- actor_id: UUID REFERENCES auth.users(id)
- action: TEXT NOT NULL
- details: JSONB NOT NULL DEFAULT '{}'
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

#### contractor_applications (030_contractor_applications.sql)

- id: UUID PRIMARY KEY DEFAULT uuid_generate_v4()
- full_name: TEXT NOT NULL
- email: TEXT
- phone: TEXT NOT NULL
- city: TEXT
- experience_years: INTEGER NOT NULL DEFAULT 0
- specializations: service_category[] NOT NULL DEFAULT '{}'
- message: TEXT
- status: contractor_application_status NOT NULL DEFAULT 'pending'
- admin_notes: TEXT
- rejection_reason: TEXT
- reviewed_by: UUID REFERENCES auth.users(id)
- reviewed_at: TIMESTAMPTZ
- approved_user_id: UUID REFERENCES auth.users(id)
- created_at: TIMESTAMPTZ NOT NULL DEFAULT NOW()

## 10. Legacy name "HomeServe AI"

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
