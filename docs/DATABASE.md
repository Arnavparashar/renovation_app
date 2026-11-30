# DATABASE.md: Renozo database (Supabase)

**Single source of truth for the database.** Production project: `bswcryjjogsroxdtaqwa` ("Homeserve"). **Status (2026-11-23): plan, awaiting owner approval. Nothing has been applied to production.**

**Rule:** `supabase/migrations/` is the truth. If this document and the migrations disagree, the migrations win: fix this document and tell the owner ([AGENTS.md rule 9](../AGENTS.md#rules-for-agents)). Sections marked **PLANNED** describe migrations that don't exist yet.

Contents: [1 Overview](#1-overview) · [2 Live state vs migrations](#2-live-state-vs-migrations) · [3 Frontend data audit](#3-frontend-data-audit) · [4 Tables](#4-tables) · [5 Relationships](#5-relationships) · [6 Roles and access](#6-roles-and-access) · [7 Storage](#7-storage) · [8 Auth](#8-auth) · [9 Planned changes](#9-planned-changes) · [10 Local workflow](#10-local-workflow) · [11 Push plan](#11-push-plan) · [12 Open questions](#12-open-questions) · [13 Reference (column level)](#13-reference-column-level) · [Change log](#change-log)

---

## 1. Overview

The database runs the business side of Renozo: leads, site visits and measurements, quotations, renovation projects with milestone payments (Razorpay), project updates, messages and photos, warranty, reviews, maintenance memberships and requests, support tickets, contractor applications and DPDP data-erasure requests.

| Supabase feature | How it is used                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Postgres         | 32 tables in `public`, 31 enum types, helper functions in schema `private`, `SECURITY DEFINER` functions for money, erasure and retention ([§13.2](#132-functions-and-triggers))                 |
| RLS              | Enabled on **every** table. Reads: owner, assigned technician or admin; public reads only for active catalogue rows and published reviews. Writes: mostly admin-only ([§6](#6-roles-and-access)) |
| Auth             | Email + password, Google OAuth, TOTP MFA (required for admins, `aal2`). A trigger creates a `user_profiles` row for every new user ([§8](#8-auth))                                               |
| Storage          | 4 buckets: `avatars` (public), `project-media`, `lead-attachments`, `maintenance-media` (private) ([§7](#7-storage))                                                                             |
| Not used         | Edge Functions, Realtime, `pg_cron`. Scheduled work is a Vercel cron (`/api/cron/memberships` → `roll_memberships`). `enforce_retention_schedule()` exists but stays unscheduled (PRD Q9)        |

**The service role bypasses RLS.** Most route handlers write with the service-role client (`src/lib/supabase/admin.ts`, `import 'server-only'`). On those paths authorization is enforced in app code (`requireAuthApi` / `requireAdminApi` + ownership checks); RLS protects direct calls made with the public anon key. [§6.3](#63-where-the-service-role-bypasses-rls) lists the main bypass paths.

---

## 2. Live state vs migrations

Audited 2026-11-23, read-only (SELECT queries in the SQL Editor, Authentication → Providers page). Nothing was changed.

### 2.1 Live project `bswcryjjogsroxdtaqwa`

| Area                                    | Live                                                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Postgres                                | 17.12                                                                                                                             |
| `public` schema                         | **empty**: no tables, views, functions, enum types or policies                                                                    |
| `private` schema                        | does not exist                                                                                                                    |
| `supabase_migrations.schema_migrations` | does not exist: no migration has ever been recorded                                                                               |
| Storage                                 | 0 buckets, 0 storage policies                                                                                                     |
| Auth users                              | 0; no trigger on `auth.users`                                                                                                     |
| Extensions                              | `plpgsql`, `pg_stat_statements`, `uuid-ossp`, `pgcrypto`, `supabase_vault`                                                        |
| Auth providers                          | Email **on**; Google **off**; all others off. Sign-ups allowed, email confirmation on, anonymous sign-ins off, manual linking off |

**After the push (2026-11-23, read-only check).** `migration list --linked`: Remote 001–036. Live matches the local replay of 001–036 exactly: 32 tables, all with RLS; 115 table + 8 storage policies; 485 columns; 154 indexes; the `public`/`private` functions; the `auth.users` trigger; the 4 buckets (same fingerprints from one SELECT run on both, via `supabase db query --linked`). Owner enabled Google; Site URL `http://localhost:3000`, redirect `http://localhost:3000/**`. **But no API role had table privileges** (DIFF-8), fixed by 037.

**After the 037 push (2026-11-24, read-only check).** `migration list --linked`: Remote 001–037. Table and sequence privileges for `anon`, `authenticated` and `service_role` on all 32 tables and 6 sequences are identical to local (114 role × object rows, same SELECT run on both, no difference). Live REST with the anon key: `reviews` (published) and `services` return 200; `bookings` and `user_profiles` return 401 / 42501. With the service-role key `bookings` and `reviews` return 200.

**Google sign-in live (2026-11-24).** The owner signed in with Google at `http://localhost:3000/login`, end to end, using a Google Cloud **Web application** OAuth client (it replaces an earlier Desktop client). Read-only check: the new user has a Google identity and a `user_profiles` row with `role = homeowner` (created by `handle_new_user()`). The client secret is entered only in the Supabase dashboard (Auth → Providers → Google), never in the repo or `.env*`.

### 2.2 Differences

| Difference                                              | Detail                                                                                                                                                                                                                                                                                                                                                                             | Action                                                                                                                                                                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **DIFF-1** Everything in the migrations is missing live | 001–032: 32 tables, 31 enums, all functions/triggers, all RLS policies, 4 buckets + storage policies, the `private` schema, the profile trigger on `auth.users`                                                                                                                                                                                                                    | Push 001–032 + the planned migrations ([§11](#11-push-plan))                                                                                                                                                                                           |
| **DIFF-2** Nothing live that isn't in a migration       | none                                                                                                                                                                                                                                                                                                                                                                               | none; no `migration repair` needed                                                                                                                                                                                                                     |
| **DIFF-3** Extension `pg_trgm`                          | created by 001, not installed live                                                                                                                                                                                                                                                                                                                                                 | 001 installs it in the `extensions` schema (`CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions`); nothing uses it yet                                                                                                                      |
| **DIFF-4** Google sign-in                               | the app shows a Google button; the provider is off live                                                                                                                                                                                                                                                                                                                            | **Done 2026-11-24:** owner enabled Google with a Web application client (secret only in the dashboard); sign-in verified end to end, profile created as homeowner                                                                                      |
| **DIFF-5** Postgres version                             | migrations were only checked on Postgres 16 containers                                                                                                                                                                                                                                                                                                                             | local stack runs Postgres 17 (`config.toml`), and every migration replays there before a push                                                                                                                                                          |
| **DIFF-6** Migration 026 cannot replay                  | 026 re-creates policy `admin_audit_log: admin select` (already made by 016), so a fresh database fails at 026                                                                                                                                                                                                                                                                      | **Fixed 2026-11-23** in 026 (T2.6): fresh replay of 001–032 on local Postgres 17 succeeds                                                                                                                                                              |
| **DIFF-7** First push failed at 001                     | 2026-11-23: `db push` stopped at 001 with `function uuid_generate_v4() does not exist` (42883). On hosted Supabase `uuid-ossp` lives in `extensions`, and the CLI push login role has only `public` on its search path; the local `postgres` role also has `extensions`, so local replays passed. Nothing was applied (Remote column empty for 001–036)                            | **Fixed 2026-11-23** (T6.6a): every `uuid_generate_v4()` → built-in `gen_random_uuid()`; 001 creates `pg_trgm` `WITH SCHEMA extensions` and no longer creates `uuid-ossp`. `scripts/db-replay-search-path.sh` replays all 36 with `search_path=public` |
| **DIFF-8** API roles have no table privileges live      | 2026-11-23, after the push: every API request failed with `permission denied for table …` (42501), even with the service-role key. Production's default privileges for tables created by `postgres` in `public` give `anon`/`authenticated`/`service_role` only TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, and nothing on sequences; the local stack grants everything, which hid it | **037** grants explicitly per role (§6.4). Test `037_table_grants` and `scripts/db-replay-search-path.sh --live-defaults` guard it. **Pushed 2026-11-24, verified live**                                                                               |

**PRD Q6 answered for production:** the live project is at migration 000; neither 026 nor any other migration has run there.

### 2.3 Repo state

- `.env.local` holds a **placeholder** Supabase URL (`your-project-ref.supabase.co`), so no local run has talked to a real database. The owner puts the production URL and keys there after the push (`.env.local` is gitignored).
- `supabase/seeds/001_services.sql` duplicates migration 006 and has no conflict handling. It stays unused; local test data goes in the new `supabase/seed.sql`.
- Local stack: `supabase/config.toml` (added 2026-11-23: Postgres 17, TOTP on, seed `./seed.sql`). Generated types: `src/types/database.ts` (since 2026-11-23, used only by new/reconnected code; owner decision). Before that: the clients in `src/lib/supabase/` are untyped and `src/types/index.ts` is hand-written.

---

## 3. Frontend data audit

"Static" = data in a TypeScript file, shipped with the build. Decisions that keep data in code: Q2 (services), Q4 (projects start as a static file, decided 2026-11-23).

### 3.1 Public pages

| Feature                          | Routes / components                                                                       | Data source                                                                                                                                                                                 | Needs from the DB                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Services                         | `/services`, `/services/[slug]`, home `ServicesIndex`, `/locations/[city]`                | **Static** `src/lib/services/data.ts` (Q2). DB `services` (72 rows from 006) is used only by `/admin/services` and `POST /api/bookings`                                                     | nothing new                                                                                                                                                                            |
| Designs                          | `/themes`, `/themes/[slug]`, `HomepageThemesCarousel`, `SavedThemesDrawer`                | **Static** `src/lib/themes/data.ts` (44 themes). Save counts from `theme_saves` (anonymous device id); the moodboard list is `localStorage`                                                 | `theme_saves` (exists in 020)                                                                                                                                                          |
| Projects                         | `/projects`, home `BeforeAfter`                                                           | **Hardcoded** constants with stock photos. Q4: becomes one static data file (T4.3), not a table                                                                                             | nothing                                                                                                                                                                                |
| Blog & Guides                    | `/blog`, `/blog/[slug]`                                                                   | **Static** `src/lib/blog/data.ts` (8 posts)                                                                                                                                                 | nothing                                                                                                                                                                                |
| Cost calculator                  | `/estimate`, home `EstimateWidget`                                                        | Rates **static** in `src/lib/estimate.ts`. "Save my estimate" → `renovation_requests` via `POST /api/renovation-requests`                                                                   | `renovation_requests`; the finish tier is saved in column `estimate_quality` (033; connected 2026-11-24, T6.7a), validated by zod against the four tiers; `notes` no longer carries it |
| How It Works, FAQs, About, legal | `/how-it-works`, `/faqs`, `/about`, `/privacy`, `/terms`, `/refund-policy`, home sections | **Static**                                                                                                                                                                                  | nothing                                                                                                                                                                                |
| Contact                          | `/contact`                                                                                | **Static** tel/mailto (Q1 open)                                                                                                                                                             | nothing                                                                                                                                                                                |
| Booking / free measurement       | `/get-started` (3 steps)                                                                  | `renovation_requests` (service role, Zod-validated, linked to the user if signed in). Measurements are recorded later by an admin (`renovation_requests.measurements`, `/admin/leads/[id]`) | `renovation_requests`. The non-working upload placeholder was removed 2026-11-23; uploads are a later task (BUILD-PLAN T7.1)                                                           |
| Testimonials                     | home `Testimonials`                                                                       | `reviews` where `published`, via `GET /api/reviews`; an admin publishes/unpublishes at `/admin/reviews` (`PATCH /api/admin/reviews/:id`); new or edited reviews are saved unpublished       | `reviews`                                                                                                                                                                              |
| Maintenance                      | `/maintenance`, `/maintenance/[slug]`, `/maintenance/plans`                               | `maintenance_services`, `maintenance_plans` (active rows; plans inactive until priced, Q8)                                                                                                  | those tables                                                                                                                                                                           |
| Careers                          | `/careers`                                                                                | `contractor_applications`                                                                                                                                                                   | that table                                                                                                                                                                             |
| Privacy rights                   | `/privacy/rights`                                                                         | `erasure_requests`                                                                                                                                                                          | that table                                                                                                                                                                             |

### 3.2 Auth, account and portals

| Area              | Routes                                                                                                  | Data source                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Sign up / sign in | `/signup`, `/login`, `/auth/callback`, `/forgot-password`, `/auth/reset-password`, `/auth/verify-email` | Supabase Auth; `handle_new_user` creates the profile; the callback reads `user_profiles.role` to choose the portal |
| Admin MFA         | `/admin/mfa/setup`, `/admin/mfa/verify`                                                                 | Auth TOTP; middleware and `private.is_admin()` require `aal2`                                                      |
| Profiles          | `/homeowner/profile`, `/admin/profile`, `/contractor/profile`                                           | `user_profiles`, `contractor_profiles`. The avatar is displayed but **there is no upload UI** (Q-DB5)              |
| Homeowner portal  | 20 pages under `/homeowner`                                                                             | fully wired to the tables in [§4](#4-tables); no mock data found                                                   |
| Admin portal      | 30+ pages under `/admin`                                                                                | fully wired                                                                                                        |
| Contractor portal | `/contractor` dashboard, jobs, visits, notifications, profile                                           | fully wired                                                                                                        |

**Summary:** every database-backed page is already written against the tables in the migrations. What's missing today is the database itself (DIFF-1). The new database work for the frontend: the estimator's finish tier (033), Google profile data (034), contractor privacy (035) and review approval (036). Lead uploads and avatar upload are later tasks (T7.1, T7.3).

---

## 4. Tables

Full columns, keys, indexes and policies per table: [§13.3](#133-tables).

| Domain      | Table                        | Purpose                                                                                    | Used by (main pages / routes)                                                                          |
| ----------- | ---------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Identity    | `user_profiles`              | One row per auth user: role, name, phone, email, city                                      | every portal layout, middleware, `/auth/callback`, profile pages                                       |
|             | `contractor_profiles`        | Contractor details: specialisations, experience, verification, rating                      | `/contractor/profile`, `/admin/team`, contractor-application approval                                  |
| Leads       | `renovation_requests`        | Leads from `/get-started` and the estimator; status pipeline; measurements; estimate range | `/get-started`, `/estimate`, `/admin/leads`, `/homeowner/requests`                                     |
|             | `site_visits`                | Measurement / survey visits for a lead                                                     | `/admin/site-visits`, `/admin/leads/[id]`                                                              |
|             | `quotations`                 | Itemised quotes (lines, GST, payment schedule)                                             | `/admin/quotations`, `/homeowner/quotations/[id]`                                                      |
| Projects    | `bookings`                   | Renovation projects (from an accepted quote) and instant service jobs                      | `/homeowner/projects`, `/homeowner/bookings`, `/admin/projects`, `/admin/bookings`, `/contractor/jobs` |
|             | `milestones`                 | Payment stages of a project (stored split, default 30/40/30)                               | project pages, `/api/payments/milestone`                                                               |
|             | `payments`                   | Razorpay orders/payments for bookings and milestones                                       | `/homeowner/payments`, `/admin/payments`, webhook                                                      |
|             | `project_updates`            | Progress posts on a project                                                                | project pages                                                                                          |
|             | `project_messages`           | Homeowner ↔ Renozo messages on a project                                                   | project pages                                                                                          |
|             | `project_photos`             | Private project photos (paths in `project-media`)                                          | project pages, `/api/project-photos`                                                                   |
|             | `warranty_requests`          | Post-handover warranty claims                                                              | `/homeowner/warranty`                                                                                  |
|             | `reviews`                    | Ratings for projects and maintenance jobs; `published` rows are public                     | `/homeowner/reviews`, home testimonials                                                                |
| Catalogue   | `services`                   | Bookable service catalogue (admin side only, Q2)                                           | `/admin/services`, `POST /api/bookings`                                                                |
| Maintenance | `customer_properties`        | A customer's homes                                                                         | membership and maintenance pages                                                                       |
|             | `maintenance_services`       | Maintenance service catalogue                                                              | `/maintenance/*`, admin maintenance                                                                    |
|             | `maintenance_plans`          | Membership plans (inactive until priced, Q8)                                               | `/maintenance/plans`, `/homeowner/membership/join`                                                     |
|             | `maintenance_subscriptions`  | A customer's membership for a property                                                     | `/homeowner/membership`, `/admin/maintenance/memberships`                                              |
|             | `maintenance_requests`       | Maintenance jobs                                                                           | `/homeowner/maintenance`, `/admin/maintenance`                                                         |
|             | `maintenance_visits`         | Technician visits                                                                          | admin and contractor visit pages                                                                       |
|             | `maintenance_request_events` | Timeline of a maintenance request                                                          | maintenance detail pages                                                                               |
|             | `maintenance_request_media`  | Photos for a maintenance request (`maintenance-media`)                                     | maintenance detail pages                                                                               |
|             | `subscription_usage`         | Visits / benefits used from a membership                                                   | membership pages                                                                                       |
|             | `maintenance_payments`       | Payments for memberships and maintenance requests                                          | membership pages, `/admin/dashboard`                                                                   |
| Support     | `support_tickets`            | Customer support tickets                                                                   | `/homeowner/support`, `/admin/tickets`                                                                 |
|             | `support_ticket_messages`    | Messages on a ticket                                                                       | ticket detail pages                                                                                    |
| Ops / DPDP  | `notification_logs`          | Every email/SMS/WhatsApp sent; in-app notification feed                                    | notifications pages, portal layouts                                                                    |
|             | `admin_audit_log`            | Append-only log of admin changes                                                           | `/admin/maintenance/audit`                                                                             |
|             | `erasure_requests`           | DPDP erasure requests                                                                      | `/privacy/rights`, admin erasure API                                                                   |
|             | `erasure_audit_log`          | Audit trail of erasure execution                                                           | admin erasure API                                                                                      |
|             | `contractor_applications`    | Applications from `/careers`                                                               | `/careers`, `/admin/contractor-applications`                                                           |
| Agents      | `agent_applications`         | Referral-agent applications (pending → approved / rejected), 040                           | mobile app (agent onboarding); admin review: website, not built yet (BUILD-PLAN T8.4)                  |
|             | `agent_commissions`          | Fixed commission per referred lead, set by an admin, 040                                   | mobile app (agent earnings); admin: website, not built yet (T8.4)                                      |
| Content     | `theme_saves`                | Anonymous theme saves (slug + device id) for real save counts                              | `/themes`, `/api/themes/[slug]/save`                                                                   |

Seed data that ships with the migrations (so it **will** reach production on push): 72 services (006), maintenance services and plans (014; plans inactive, Q8).

---

## 5. Relationships

Key columns only. The "who did it" columns pointing at `auth.users` (`created_by`, `reviewed_by`, `actor_id`, `recorded_by`, `uploaded_by`, `assigned_to`, `approved_by`, `executed_by`) are left out for readability; see [§13.3](#133-tables). Since 019, `bookings.homeowner_id` / `contractor_id` and `contractor_profiles.user_id` also reference `user_profiles.user_id`.

```mermaid
erDiagram
    AUTH_USERS ||--|| user_profiles : "user_id"
    AUTH_USERS ||--o| contractor_profiles : "user_id"
    AUTH_USERS |o--o{ renovation_requests : "user_id (nullable)"
    AUTH_USERS |o--o{ renovation_requests : "referred_by_agent_id (nullable)"
    AUTH_USERS ||--o| agent_applications : "user_id"
    AUTH_USERS |o--o{ agent_commissions : "agent_id"
    renovation_requests ||--o| agent_commissions : "renovation_request_id"
    renovation_requests ||--o{ site_visits : "request_id"
    renovation_requests ||--o{ quotations : "request_id"
    site_visits |o--o{ quotations : "site_visit_id"
    renovation_requests |o--o{ bookings : "request_id"
    quotations |o--o{ bookings : "quotation_id"
    services |o--o{ bookings : "service_id"
    AUTH_USERS ||--o{ bookings : "homeowner_id"
    AUTH_USERS |o--o{ bookings : "contractor_id"
    bookings ||--o{ milestones : "booking_id"
    bookings ||--o{ payments : "booking_id"
    milestones |o--o{ payments : "milestone_id"
    bookings ||--o{ project_updates : "booking_id"
    bookings ||--o{ project_messages : "booking_id"
    bookings ||--o{ project_photos : "booking_id"
    project_updates |o--o{ project_photos : "update_id"
    bookings |o--o{ warranty_requests : "booking_id"
    quotations |o--o{ warranty_requests : "quotation_id"
    bookings |o--o{ reviews : "booking_id"
    maintenance_requests |o--o{ reviews : "maintenance_request_id"
    bookings |o--o{ notification_logs : "booking_id"
    AUTH_USERS ||--o{ customer_properties : "user_id"
    bookings |o--o{ customer_properties : "booking_id"
    maintenance_plans ||--o{ maintenance_subscriptions : "plan_id"
    customer_properties ||--o{ maintenance_subscriptions : "property_id"
    maintenance_subscriptions |o--o{ maintenance_subscriptions : "renewed_from_id"
    customer_properties ||--o{ maintenance_requests : "property_id"
    maintenance_services ||--o{ maintenance_requests : "service_id"
    maintenance_subscriptions |o--o{ maintenance_requests : "subscription_id"
    bookings |o--o{ maintenance_requests : "booking_id"
    maintenance_requests ||--o{ maintenance_visits : "request_id"
    maintenance_requests ||--o{ maintenance_request_events : "request_id"
    maintenance_requests ||--o{ maintenance_request_media : "request_id"
    maintenance_subscriptions ||--o{ subscription_usage : "subscription_id"
    maintenance_requests |o--o{ subscription_usage : "request_id"
    maintenance_subscriptions |o--o{ maintenance_payments : "subscription_id"
    maintenance_requests |o--o{ maintenance_payments : "request_id"
    AUTH_USERS |o--o{ support_tickets : "user_id"
    support_tickets ||--o{ support_ticket_messages : "ticket_id"
    AUTH_USERS ||--o{ erasure_requests : "user_id"
    erasure_requests ||--o{ erasure_audit_log : "request_id"
```

No foreign keys, so not drawn: `theme_saves`, `admin_audit_log` (only `actor_id`), `contractor_applications` (only reviewer / approved-user ids).

---

## 6. Roles and access

### 6.1 Roles

| Role                    | Who                                                                    | How Postgres sees it                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Public visitor          | not signed in                                                          | `anon`                                                                                                                  |
| Homeowner               | anyone who signs up                                                    | `authenticated`, `user_profiles.role = 'homeowner'`                                                                     |
| Contractor / technician | Renozo's own contractor, created by an admin                           | `authenticated`, `role = 'contractor'`                                                                                  |
| Agent (040)             | referral partner: a homeowner who applied and was approved by an admin | `authenticated`, `role = 'agent'` (`private.is_agent()`); set only by `review_agent_application()` or a service context |
| Admin                   | Renozo staff, created by an admin, **TOTP required**                   | `authenticated`, `role = 'admin'` **and** JWT `aal = 'aal2'` (`private.is_admin()`, 032)                                |
| Server                  | route handlers, cron, Razorpay webhook                                 | `service_role`: **bypasses RLS**                                                                                        |

### 6.2 Access matrix

R = read, W = write. "own" = rows linked to the signed-in user. Admin has full access to every table unless noted. Exact policy text: [§13.3](#133-tables).

| Table                                          | Visitor             | Homeowner                                                                                            | Contractor                | Admin                 |
| ---------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------- | --------------------- |
| `user_profiles`                                | –                   | R/W own (role and user_id locked by trigger); R the contractor assigned to one of own bookings (035) | R/W own                   | all                   |
| `contractor_profiles`                          | R verified          | R verified                                                                                           | R/W own (guarded columns) | all                   |
| `services`                                     | R active            | R active                                                                                             | R active                  | all                   |
| `renovation_requests`                          | – (insert via API)  | R own                                                                                                | –                         | all                   |
| `site_visits`                                  | –                   | R for own leads                                                                                      | –                         | all                   |
| `quotations`                                   | –                   | R own non-draft; update own only while `sent`/`viewed` (guard trigger)                               | –                         | all                   |
| `bookings`                                     | –                   | R own                                                                                                | R assigned                | all                   |
| `milestones`                                   | –                   | R own bookings                                                                                       | R assigned bookings       | all                   |
| `payments`                                     | –                   | R own bookings                                                                                       | –                         | all                   |
| `project_updates`                              | –                   | R own bookings where `is_public`                                                                     | –                         | all                   |
| `project_messages`                             | –                   | R own bookings; insert as `homeowner`                                                                | –                         | all                   |
| `project_photos`                               | –                   | R own bookings where `visible_to_customer`                                                           | –                         | all                   |
| `warranty_requests`                            | –                   | R own; insert own (status `new`, admin fields empty)                                                 | –                         | all                   |
| `reviews`                                      | R published         | R published + own (insert via API)                                                                   | R published               | all                   |
| `customer_properties`                          | –                   | R/W own                                                                                              | –                         | all                   |
| `maintenance_services`, `maintenance_plans`    | R active            | R active                                                                                             | R active                  | all                   |
| `maintenance_subscriptions`                    | –                   | R own                                                                                                | –                         | all                   |
| `maintenance_requests`                         | –                   | R own                                                                                                | R assigned                | all                   |
| `maintenance_visits`                           | –                   | R for own requests                                                                                   | R own visits              | all                   |
| `maintenance_request_events`, `_media`         | –                   | R own where `visible_to_customer`                                                                    | R media for own visits    | all                   |
| `subscription_usage`, `maintenance_payments`   | –                   | R own                                                                                                | –                         | all                   |
| `support_tickets`, `support_ticket_messages`   | –                   | R own                                                                                                | –                         | all                   |
| `notification_logs`                            | –                   | R own                                                                                                | R own                     | all                   |
| `erasure_requests`                             | –                   | R own (insert via API)                                                                               | –                         | all                   |
| `admin_audit_log`                              | –                   | –                                                                                                    | –                         | R + insert only       |
| `erasure_audit_log`, `contractor_applications` | – (careers via API) | –                                                                                                    | –                         | all                   |
| `theme_saves`                                  | – (via API)         | – (via API)                                                                                          | –                         | – (service role only) |

**No table is writable by the public.** Public submissions (leads, careers, erasure, theme saves) go through validated, rate-limited API routes that use the service role.

**Agents (040).** An agent has the homeowner rights on their own rows (profile, own application) plus: `agent_applications` R own, insert own while a homeowner and only as `pending`; `agent_commissions` R own, no writes; `renovation_requests` **no direct access**: create through `submit_agent_referral()` (client consent required, max 20 per 24 h) and read through `get_agent_referrals()` (minimal fields of own referrals + commission). Customers and contractors get nothing on the agent tables. Admins (aal2): all, plus `review_agent_application()`.

### 6.3 Where the service role bypasses RLS

`src/lib/supabase/admin.ts` is imported by 61 non-test files under `src/` (2026-11-23). The main paths:

| Path                                                                                              | Why the service role                                                  | App-side check                              |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------- |
| `POST /api/renovation-requests`, `/api/contractor-applications`, `/api/themes/[slug]/save`        | anonymous visitors have no insert policy                              | Zod validation + rate limit (middleware)    |
| `POST /api/reviews`, `/api/privacy/erasure`, `/api/support/tickets`, `/api/project-messages` etc. | inserts that RLS reserves for admins, or that write several tables    | `requireAuthApi()` + ownership check        |
| `/api/admin/**`, admin pages                                                                      | cross-user reads/writes                                               | `requireAdminApi()` / `isMfaAdmin()` (aal2) |
| `/api/payments/**`, Razorpay webhook, `/api/maintenance/payments/verify`                          | money goes through `SECURITY DEFINER` functions (`settle_payment`, …) | signature check (`safeEqual`)               |
| `/api/cron/memberships`                                                                           | `roll_memberships()`                                                  | `CRON_SECRET` bearer                        |
| `getThemeSaveCounts()` (`/themes` page)                                                           | `theme_save_counts()` is revoked from client roles                    | none needed (counts only)                   |

Rule for new code: use `server.ts` (RLS applies) unless RLS can't express the access, and keep the app-side check whenever the service role is used.

### 6.4 Table privileges (grants, migration 037)

Grants decide which operations reach RLS; RLS decides the rows. No default privileges are set, so **every new table migration must enable RLS and grant explicitly** (rule below).

| Role            | Tables                                                                                                   | Sequences     |
| --------------- | -------------------------------------------------------------------------------------------------------- | ------------- |
| `service_role`  | all privileges on every table                                                                            | all           |
| `authenticated` | SELECT, INSERT, UPDATE, DELETE on every table (no TRUNCATE, which ignores RLS; no REFERENCES/TRIGGER)    | USAGE, SELECT |
| `anon`          | SELECT on `contractor_profiles`, `maintenance_plans`, `maintenance_services`, `reviews`, `services` only | none          |

How the `anon` list was derived: from `pg_policies`, a policy counts for visitors when it applies to `anon` or `public` and one of its OR-branches needs no signed-in user (no `auth.uid()`, `is_admin()`, booking or technician helper). Only these five SELECT policies qualify (`is_verified`, `is_active`, `published`). No table lets a visitor INSERT: the lead form posts to an API route that uses the service role. Function EXECUTE grants are unchanged (explicit since 005/013/031/035).

**New-table rule:** in the same migration, `ALTER TABLE … ENABLE ROW LEVEL SECURITY`, then `REVOKE ALL ON <table> FROM anon, authenticated;`, `GRANT ALL ON <table> TO service_role;`, `GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO authenticated;`, and grant `anon` only what a visitor policy allows (and add the pair to `expected_anon` in `supabase/tests/database/037_table_grants.test.sql`). The same for a new sequence (`USAGE, SELECT` to authenticated). The REVOKE matters locally: the local stack's defaults grant everything, and the test fails if a role has more than expected.

---

## 7. Storage

All created by migrations (005, 012). **None exist live yet** (DIFF-1).

| Bucket              | Public | Limit | Types                | Access                                                                                                    |
| ------------------- | ------ | ----- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| `avatars`           | yes    | 2 MB  | jpeg, png, webp      | anyone reads; a user writes only `{uid}/…` (no upload UI yet: later task T7.3)                            |
| `project-media`     | no     | 15 MB | jpeg, png, webp, pdf | admin manages; homeowner reads files linked in `project_photos` for own bookings (signed URLs, 027)       |
| `lead-attachments`  | no     | 10 MB | jpeg, png, webp, pdf | admin manages. Not used by the app yet; customer uploads are a later task (T7.1, needs its own migration) |
| `maintenance-media` | no     | 8 MB  | jpeg, png, webp      | admin manages; homeowner and assigned technician read linked files                                        |

Project gallery and design/blog images stay in code for now (Q4, Q2), so no public content bucket is planned.

---

## 8. Auth

- **Providers:** email + password with email confirmation (on live). Google OAuth **on live since 2026-11-24** (DIFF-4): Google Cloud OAuth client of type **Web application**, authorized redirect URI = the project's Supabase callback (`https://<ref>.supabase.co/auth/v1/callback`); its client secret lives only in the Supabase dashboard.
- **Profile link:** `auth.users.id` → `user_profiles.user_id` (unique, ON DELETE CASCADE). Trigger `on_auth_user_created` → `handle_new_user()` (latest: 018) creates the profile with `role = 'homeowner'`, name and phone from sign-up metadata, and the email. Since 034 it also copies Google's `name` (fallback) and `avatar_url` / `picture`.
- **Roles:** `user_profiles.role` (`user_role` enum). Public sign-up can only create homeowners: the trigger ignores any role in the metadata, and `guard_user_profiles` blocks role and user_id changes by non-privileged users. Admin and contractor accounts are created with `node scripts/set-role.mjs <email> <admin|contractor>` (service role, run by the owner).
- **Helpers (schema `private`):** `current_user_role()`, `is_admin()` (role `admin` **and** `aal2`, 032), `is_agent()` (040), `is_privileged()`, `is_assigned_technician()`, `is_service_context()`.
- **Admin MFA:** enforced in three layers: middleware (`/admin` needs `aal2`), API helpers (`isMfaAdmin`), and the database (`is_admin()`). An admin who has signed in with only a password sees no admin data until they complete TOTP.
- **Routing:** `/auth/callback` reads the role and sends the user to `/homeowner`, `/contractor` or `/admin`.

---

## 9. Planned changes

Every change is a migration file. Because production is empty (DIFF-1), **no planned migration ALTERs or DROPs anything that exists live today.** Items 033–036 do alter objects created earlier **in the same push** (marked "alters 0NN").

| #     | File                                                             | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                           | Why                                                                                         | Alters / drops                                                                                                                                                                                        |
| ----- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T2.6  | `026_admin_mfa.sql` (**edit**)                                   | Adds `DROP POLICY IF EXISTS "admin_audit_log: admin select" ON admin_audit_log;` before its `CREATE POLICY`                                                                                                                                                                                                                                                                                                                                            | fresh replay fails at 026 (DIFF-6); owner-instructed fix                                    | **Done 2026-11-23.** Edits a migration file never applied to production; drops only a policy created by 016 earlier in the same replay                                                                |
| T6.6a | 001, 002, 004, 011, 016, 020, 022, 026, 027, 028, 030 (**edit**) | 33 primary-key defaults `uuid_generate_v4()` → `gen_random_uuid()` (built into Postgres 13+); 001: `CREATE SCHEMA IF NOT EXISTS extensions`, `pg_trgm` `WITH SCHEMA extensions`, `uuid-ossp` no longer created (unused)                                                                                                                                                                                                                                | first push failed at 001 (DIFF-7)                                                           | **Done 2026-11-23.** Owner-instructed edit; production has no migration applied. Resulting schema identical to before apart from the default expression                                               |
| 037   | `037_explicit_table_grants.sql`                                  | REVOKE ALL on tables/sequences from anon, authenticated; GRANT ALL to service_role; S/I/U/D (+ sequence USAGE, SELECT) to authenticated; SELECT on 5 visitor tables to anon (§6.4)                                                                                                                                                                                                                                                                     | live API roles had no privileges (DIFF-8)                                                   | **Live 2026-11-24** (pushed by owner, verified read-only)                                                                                                                                             |
| 038   | `038_accept_quotation_function.sql`                              | New function `accept_quotation(p_quotation_id, p_homeowner_id, p_booking_number, p_city, p_milestones)`: in ONE transaction claims the quotation (only if `sent`/`viewed`, else SQLSTATE `HS409`), inserts the project booking from the quotation's stored values, inserts the milestones, marks the lead `won`; returns the booking id. Empty milestones → `HS422`. `SECURITY INVOKER`, `search_path = ''`, EXECUTE only for `service_role`           | quote accept was 4 separate calls; a crash mid-way could leave partial state (T2.1a)        | **Written + tested locally 2026-11-24** (`038_*.test.sql`, 17 checks; replay with `--live-defaults` passes). **Not pushed**: owner runs `db push`                                                     |
| 039   | `039_rebrand_seed_text.sql`                                      | Data only, no schema change. In the rows seeded by 014 (12 `maintenance_services` by slug, 3 `maintenance_plans` by code) replaces "HomeServe" with "Renozo" in the customer-facing text (name, summary/tagline, description, notes, inclusions/benefits/exclusions), only where it still appears. Locally: 12 services + 1 plan (`complete`) updated; a second run updates 0. 006 seeded no text with the name. Internal `homeserve` values untouched |
| 040   | `040_agent_referrals.sql`                                        | Referral agents: `user_role` + `agent`; `agent_applications`; `renovation_requests.referred_by_agent_id` + required client consent (flag + timestamp, CHECK); `agent_commissions` (`commission_type` 'fixed', amount, status); `private.is_agent()`, `submit_agent_referral()`, `get_agent_referrals()`, `review_agent_application()`; RLS + explicit grants. Local only, not pushed                                                                   |
| 041   | `041_erasure_agent_data.sql`                                     | `CREATE OR REPLACE FUNCTION execute_erasure()`: agent application deleted, commissions kept with `agent_id` NULL, referred leads unlinked; fixes two 028 statements that always failed (`theme_saves.user_id` does not exist; `reviews.homeowner_id` is NOT NULL). Local only, not pushed                                                                                                                                                              |
| 033   | `033_lead_estimate_quality.sql`                                  | `ALTER TABLE renovation_requests ADD COLUMN estimate_quality TEXT CHECK (estimate_quality IN ('Essential','Standard','Premium','Luxury'))`, nullable                                                                                                                                                                                                                                                                                                   | the estimator's finish tier is only free text in `notes`                                    | alters 002 (adds a nullable column). **Written + tested locally 2026-11-23** (`033_*.test.sql`)                                                                                                       |
| 034   | `034_google_profile_fields.sql`                                  | `CREATE OR REPLACE FUNCTION handle_new_user()`: name falls back to `raw_user_meta_data->>'name'`; copies `avatar_url` when present. Role still forced to `homeowner`; same `SECURITY DEFINER` and `search_path`                                                                                                                                                                                                                                        | Google sends `name` and `avatar_url`; profiles miss them                                    | replaces the 018 function. **Written + tested locally 2026-11-23** (`034_*.test.sql`)                                                                                                                 |
| 035   | `035_contractor_profile_visibility.sql`                          | New helper `private.has_booking_with_contractor(uuid)` (SECURITY DEFINER, `search_path=''`, EXECUTE for anon/authenticated/service_role). Re-creates policy `user_profiles: select`: own row, admin (aal2), or a contractor's row when the reader has a booking assigned to that contractor                                                                                                                                                            | Any signed-in user could read the contractor's phone and email (owner: not intended, Q-DB6) | drops + re-creates the 005 policy `user_profiles: select`. **Written + tested locally 2026-11-23** (`035_*.test.sql`, 12 assertions incl. a signed-in homeowner with no booking)                      |
| 036   | `036_reviews_unpublished_by_default.sql`                         | `ALTER TABLE reviews ALTER COLUMN published SET DEFAULT false`                                                                                                                                                                                                                                                                                                                                                                                         | Owner decision Q14 (2026-11-23): reviews are public only after admin approval               | alters the 015 default; existing rows unchanged. **Written + tested locally 2026-11-23** (`036_*.test.sql`). Until the admin publish action exists (T6.7), new reviews stay hidden from the home page |
| –     | `supabase/config.toml` (new)                                     | `supabase init`; Postgres `major_version = 17`; seed path `./seed.sql`                                                                                                                                                                                                                                                                                                                                                                                 | local stack matching production                                                             | none                                                                                                                                                                                                  |
| –     | `supabase/seed.sql` (new, **local only**)                        | Test admin, homeowner and contractor (`@example.test`, local-only password); a lead → site visit → sent quotation → accepted project with 30/40/30 milestones, a payment, an update and a message; published and unpublished reviews; a property and an active membership (a plan activated **locally only**); a support ticket. No services (006 loads them)                                                                                          | testing every portal locally                                                                | none (never pushed: `db push` without `--include-seed`). **Done 2026-11-23**                                                                                                                          |
| –     | `src/types/database.ts` (generated)                              | `supabase gen types typescript`; used by new and reconnected code                                                                                                                                                                                                                                                                                                                                                                                      | typed queries                                                                               | none. **Done 2026-11-23** (from local DB at 036). Typing the three shared clients is a later task (BUILD-PLAN T7.2)                                                                                   |

Frontend work after the push, one page per commit: ~~`/estimate` + `/get-started` send and store the finish tier (033); admin lead page shows the tier~~ (done 2026-11-24, T6.7a); ~~review publish/unpublish action (Q14)~~ (done 2026-11-24, T6.7b: `/admin/reviews`). The projects static data file (Q4) is frontend-only work under T4.3.

---

## 10. Local workflow

| Step                                   | Command                                                                                                                                                                                                                                                                                              | Who   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Create local config (one-off)          | `npx supabase init` (done: CLI `supabase` 2.122.1 is a pinned dev dependency)                                                                                                                                                                                                                        | agent |
| Start the local stack (Docker running) | `npx supabase start`                                                                                                                                                                                                                                                                                 | agent |
| Replay all migrations + `seed.sql`     | `npx supabase db reset` (**local only**)                                                                                                                                                                                                                                                             | agent |
| Check a migration                      | SQL against the local DB: tables, `relrowsecurity`, `pg_policies`, test queries as `anon` / homeowner / aal1 admin / aal2 admin                                                                                                                                                                      | agent |
| Run the database tests                 | `npx supabase test db supabase/tests/database` (pgTAP; `000_rls_baseline`: RLS on every table, `anon` can’t insert/update/delete anywhere)                                                                                                                                                           | agent |
| Generate types                         | `npx supabase gen types typescript --local > src/types/database.ts`                                                                                                                                                                                                                                  | agent |
| Replay as the hosted push sees it      | `bash scripts/db-replay-search-path.sh [--live-defaults] [--until NNN]` (`--live-defaults`: start from production's default privileges, no automatic grants; empty baseline, every migration with `search_path=public`, then `npx supabase db reset` to restore the seed). Must pass before any push | agent |
| Gates                                  | `npm ci`, `npm run build`, `npx tsc --noEmit`, `npm run lint`, `npm test`                                                                                                                                                                                                                            | agent |

**Extension rule:** never rely on the search path for an extension object. Use a built-in (`gen_random_uuid()`), or schema-qualify (`extensions.crypt(…)`, `extensions.gin_trgm_ops`), also inside functions with a pinned `search_path`; `CREATE EXTENSION … WITH SCHEMA extensions`.

The repo's `001_…` file names work with the CLI (the numeric prefix is the version): verified 2026-11-23, the local stack applied 001–025 on Postgres 17 and stopped at 026 with the known duplicate-policy error (DIFF-6).

---

## 11. Push plan

Agents never hold production credentials. The owner runs every command that needs them, in their own terminal.

1. **Owner:** `npx supabase login`, then `npx supabase link --project-ref bswcryjjogsroxdtaqwa` (asks for the database password; never paste it in chat).
2. **Owner:** `npx supabase migration list` and share the output. Expected: every local migration listed, the **Remote** column empty (production has no history, DIFF-1). If any remote version shows up, stop: propose `supabase migration repair` commands and wait for an explicit "yes". `db push` must never re-run an applied migration.
3. **Owner:** backup to a folder **outside the repo** (never committed):
   - `npx supabase db dump -f ../../supabase-backups/2026-MM-DD/schema.sql`
   - `npx supabase db dump --data-only -f ../../supabase-backups/2026-MM-DD/data.sql`
   - (also `--role-only` for roles). Production is empty today, so these are small, but they prove the restore path.
4. **Owner:** `npx supabase db push --dry-run` and share the output. First push (done 2026-11-23): exactly 001–036. Second push (done 2026-11-24): exactly `037_explicit_table_grants.sql`. Before this step the agent has run `scripts/db-replay-search-path.sh` with and without `--live-defaults` on the final migrations (DIFF-7, DIFF-8).
5. **Owner:** after an explicit go-ahead, `npx supabase db push` (**no `--include-seed`**).
6. **Agent (read-only):** in the dashboard, check tables, RLS flags, policies, functions, buckets and `schema_migrations` against this document; record the result in the Change log.
7. **Owner, after the push:**
   - Create the first admin: `node scripts/set-role.mjs <email> admin "Name" "<password>"` (`.env.local` pointing at production), then enrol TOTP at `/admin/mfa/setup`.
   - Auth → URL configuration: Site URL and redirect URL `<site>/auth/callback`; Google provider with a **Web application** OAuth client (not Desktop), secret entered only in the dashboard (DIFF-4).
   - Put the production URL and keys in `.env.local` and in Vercel (the service-role key only server-side).
8. **Agent:** `npx supabase gen types typescript --linked > src/types/database.ts` once linked (or `--local`; the schemas are identical after the push).

---

## 12. Open questions

| ID    | Question                                                                            | Recommendation                                                                      |
| ----- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Q-DB1 | Lead form uploads now?                                                              | **Answered 2026-11-23:** not now; placeholder hidden; later task T7.1               |
| Q14   | Reviews: auto-publish or admin approval?                                            | **Answered 2026-11-23:** admin approval first (036)                                 |
| Q-DB2 | Generated types: new code only, or type the shared clients too?                     | **Answered 2026-11-23:** new and reconnected code only; shared clients later (T7.2) |
| Q-DB3 | Supabase CLI: `npx` or a pinned dev dependency?                                     | **Answered 2026-11-23:** pinned dev dependency (`supabase` 2.122.1)                 |
| Q-DB4 | Backups folder?                                                                     | **Answered 2026-11-23:** `../../supabase-backups/`, never committed                 |
| Q-DB5 | Avatar upload UI now or later?                                                      | **Answered 2026-11-23:** later (T7.3)                                               |
| Q-DB6 | `user_profiles: select` let any signed-in user read the contractor’s profile row    | **Answered 2026-11-23:** not intended; fixed by 035                                 |
| Q1    | (existing) Real contact details: unrelated to the database, listed for completeness | –                                                                                   |

---

## 13. Reference (column level)

### 13.1 Enum types

| Type                            | Values                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_role`                     | homeowner, contractor, admin, agent                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `contractor_type`               | employed, marketplace                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `booking_type`                  | instant, project                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `booking_status`                | pending, payment_pending, confirmed, assigned, in_progress, milestone_1_done, milestone_2_done, completed, cancelled, refunded                                                                                                                                                                                                                                                                                                                                    |
| `milestone_status`              | pending, in_progress, completed, approved                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `payment_status`                | created, authorized, captured, failed, refunded                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `payment_type`                  | booking_full, milestone_1, milestone_2, milestone_3                                                                                                                                                                                                                                                                                                                                                                                                               |
| `notification_channel`          | email, sms, whatsapp                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `notification_event`            | booking_created, booking_confirmed, booking_assigned, booking_started, milestone_completed, milestone_payment_due, booking_completed, booking_cancelled, payment_received, payment_failed, maintenance_request_received, maintenance_request_confirmed, maintenance_visit_scheduled, maintenance_completed, maintenance_payment_received, membership_purchased, membership_renewal_reminder, membership_expiry_notice, warranty_update, technician_visit_assigned |
| `service_category`              | Plumbing, Electrical, Carpentry, Painting, Civil Work, Interior Design, Modular Kitchen, Home Cleaning, Pest Control, False Ceiling, Flooring, Waterproofing, AC Repair, Appliance Repair, Deep Cleaning, Bathroom Remodeling, Kitchen Remodeling, CCTV Installation, Solar Installation, Smart Home, Gardening & Landscaping, Custom Furniture                                                                                                                   |
| `price_unit`                    | fixed, per_sqft, per_hour, per_unit                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `lead_status`                   | new, contacted, qualified, site_visit_scheduled, site_visit_completed, quote_preparation, quote_sent, negotiation, won, lost                                                                                                                                                                                                                                                                                                                                      |
| `property_type`                 | 1BHK, 2BHK, 3BHK, 4BHK, Villa, Independent House, Other                                                                                                                                                                                                                                                                                                                                                                                                           |
| `ncr_city`                      | Delhi, Noida, Greater Noida, Ghaziabad, Gurugram, Faridabad, Other                                                                                                                                                                                                                                                                                                                                                                                                |
| `renovation_scope`              | full_home, kitchen, bathroom, living_room, bedroom, painting, flooring, false_ceiling, electrical, plumbing, carpentry, civil_work, other                                                                                                                                                                                                                                                                                                                         |
| `budget_range`                  | under_5L, 5_10L, 10_20L, 20_30L, 30L_plus, not_sure                                                                                                                                                                                                                                                                                                                                                                                                               |
| `timeline_preference`           | immediately, within_1_month, 1_3_months, 3_6_months, just_exploring                                                                                                                                                                                                                                                                                                                                                                                               |
| `site_visit_status`             | requested, scheduled, completed, rescheduled, cancelled                                                                                                                                                                                                                                                                                                                                                                                                           |
| `quotation_status`              | draft, sent, viewed, accepted, rejected, revision_requested, expired                                                                                                                                                                                                                                                                                                                                                                                              |
| `warranty_request_status`       | new, under_review, site_visit_required, in_progress, resolved, closed                                                                                                                                                                                                                                                                                                                                                                                             |
| `update_category`               | before, progress, milestone, completion, general                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `message_sender`                | homeowner, homeserve                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `maintenance_category`          | plumbing, electrical, carpentry, ac_servicing, appliance_servicing, pest_control, deep_cleaning, painting_touchups, waterproofing_inspection, bathroom_maintenance, kitchen_maintenance, home_inspection                                                                                                                                                                                                                                                          |
| `maintenance_request_status`    | requested, confirmed, scheduled, visit_underway, in_progress, completed, customer_confirmed, closed, cancelled                                                                                                                                                                                                                                                                                                                                                    |
| `maintenance_visit_status`      | scheduled, completed, missed, rescheduled, cancelled                                                                                                                                                                                                                                                                                                                                                                                                              |
| `membership_status`             | pending_payment, active, upcoming, expired, cancelled                                                                                                                                                                                                                                                                                                                                                                                                             |
| `maintenance_emergency_support` | none, guidance_only, priority_response                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `support_ticket_status`         | open, in_progress, resolved, closed                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `support_ticket_category`       | general, renovation, maintenance, billing, account, other                                                                                                                                                                                                                                                                                                                                                                                                         |
| `erasure_request_status`        | pending, in_review, approved, executing, completed, rejected                                                                                                                                                                                                                                                                                                                                                                                                      |
| `contractor_application_status` | pending, approved, rejected                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `agent_application_status`      | pending, approved, rejected                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `agent_commission_status`       | pending, approved, paid, cancelled                                                                                                                                                                                                                                                                                                                                                                                                                                |

### 13.2 Functions and triggers

**Functions:** `accept_quotation` (038, quote accept in one transaction), `execute_erasure` (latest: 041, incl. agent data), `get_agent_referrals` (040, agent's own referrals, minimal fields), `review_agent_application` (040, admin approve/reject), `submit_agent_referral` (040, agent submits a consented client), `create_project_milestones` (latest: 031, 30/40/30), `current_user_role`, `enforce_retention_schedule` (029, unscheduled), `execute_erasure` (028), `fail_payment`, `fail_maintenance_payment`, `generate_*_number` (booking, erasure, maintenance request, quotation, request, support ticket), `guard_contractor_profiles`, `guard_quotations`, `guard_user_profiles`, `handle_new_user` (latest: 034), `recalculate_request_charges`, `refund_payment`, `refund_maintenance_payment`, `refund_maintenance_payment_by_order` (017), `roll_memberships`, `settle_payment` (009), `settle_maintenance_payment`, `theme_save_count`, `theme_save_counts` (020), `update_contractor_stats`, `update_updated_at`; schema `private`: `is_admin` (latest: 032, requires `aal2`), `is_privileged`, `is_assigned_technician`, `has_booking_with_contractor` (035), `is_service_context`, `current_user_role`.

EXECUTE is revoked from `PUBLIC` / `anon` / `authenticated` on the payment, refund, erasure, retention, theme-count and quote-accept (`accept_quotation`, 038: granted to `service_role` only) functions.

**Triggers:** `on_auth_user_created` (auth.users → profile); `auto_create_milestones` (bookings); `on_review_inserted` (contractor stats); `guard_*` on `user_profiles`, `contractor_profiles`, `quotations`; number generators on `bookings`, `renovation_requests`, `quotations`, `maintenance_requests`, `support_tickets`, `erasure_requests`; `*_updated_at` on 17 tables.

### 13.3 Tables

Generated from the LOCAL database after replaying migrations 001–037 (`npx supabase db reset`), by querying `pg_catalog` and `pg_policies`: every column with its type, nullability and default; keys and checks; indexes; RLS policies. Regenerate it after every migration. Policy role `public` means every role (`anon` and `authenticated`); the `USING` expression decides who matches. Long expressions are cut; the migrations are authoritative.

#### `admin_audit_log`

_Created in `016_maintenance_completion.sql`._

| Column        | Type                     | Null | Default           | Keys / notes        |
| ------------- | ------------------------ | ---- | ----------------- | ------------------- |
| `id`          | uuid                     | no   | gen_random_uuid() | PK                  |
| `actor_id`    | uuid                     | yes  |                   | FK → auth.users(id) |
| `action`      | text                     | no   |                   |                     |
| `entity_type` | text                     | no   |                   |                     |
| `entity_id`   | uuid                     | yes  |                   |                     |
| `summary`     | text                     | no   |                   |                     |
| `details`     | jsonb                    | no   | '{}'::jsonb       |                     |
| `created_at`  | timestamp with time zone | no   | now()             |                     |

Indexes (besides PK/unique constraints): `idx_admin_audit_log_actor` (actor_id, created_at DESC), `idx_admin_audit_log_entity` (entity_type, entity_id), `idx_audit_actor` (actor_id), `idx_audit_created` (created_at DESC), `idx_audit_entity` (entity_type, entity_id)

RLS policies:

| Policy                        | Command | Roles  | USING                                      | WITH CHECK                                 |
| ----------------------------- | ------- | ------ | ------------------------------------------ | ------------------------------------------ |
| admin_audit_log: admin insert | INSERT  | public |                                            | `( SELECT private.is_admin() AS is_admin)` |
| admin_audit_log: admin select | SELECT  | public | `( SELECT private.is_admin() AS is_admin)` |                                            |

#### `agent_applications`

_Created in `040_agent_referrals.sql`._

| Column             | Type                     | Null | Default                             | Keys / notes                |
| ------------------ | ------------------------ | ---- | ----------------------------------- | --------------------------- |
| `id`               | uuid                     | no   | gen_random_uuid()                   | PK                          |
| `user_id`          | uuid                     | no   |                                     | FK → auth.users(id), unique |
| `full_name`        | text                     | no   |                                     |                             |
| `phone`            | text                     | no   |                                     |                             |
| `city`             | text                     | yes  |                                     |                             |
| `occupation`       | text                     | yes  |                                     |                             |
| `message`          | text                     | yes  |                                     |                             |
| `status`           | agent_application_status | no   | 'pending'::agent_application_status |                             |
| `rejection_reason` | text                     | yes  |                                     |                             |
| `reviewed_by`      | uuid                     | yes  |                                     | FK → auth.users(id)         |
| `reviewed_at`      | timestamp with time zone | yes  |                                     |                             |
| `created_at`       | timestamp with time zone | no   | now()                               |                             |
| `updated_at`       | timestamp with time zone | no   | now()                               |                             |

Indexes (besides PK/unique constraints): `idx_agent_applications_status` (status)

RLS policies:

| Policy                                  | Command | Roles  | USING                                                                                   | WITH CHECK                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent_applications: admin delete        | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                                                                                                                                                                                                                                                             |
| agent_applications: admin update        | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                                                                  |
| agent_applications: insert own          | INSERT  | public |                                                                                         | `((user_id = ( SELECT auth.uid() AS uid)) AND (( SELECT private.current_user_role() AS current_user_role) = 'homeowner'::user_role) AND (status = 'pending'::agent_application_status) AND (reviewed_by IS NULL) AND (reviewed_at IS NULL) AND (rejection_reason IS NULL))` |
| agent_applications: select own or admin | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                                                                                                                                                                                                                                                             |

#### `agent_commissions`

_Created in `040_agent_referrals.sql`._

| Column                  | Type                     | Null | Default                            | Keys / notes                                |
| ----------------------- | ------------------------ | ---- | ---------------------------------- | ------------------------------------------- |
| `id`                    | uuid                     | no   | gen_random_uuid()                  | PK                                          |
| `agent_id`              | uuid                     | yes  |                                    | FK → auth.users(id)                         |
| `renovation_request_id` | uuid                     | no   |                                    | FK → public.renovation_requests(id), unique |
| `commission_type`       | text                     | no   | 'fixed'::text                      |                                             |
| `amount`                | numeric                  | no   |                                    |                                             |
| `status`                | agent_commission_status  | no   | 'pending'::agent_commission_status |                                             |
| `admin_notes`           | text                     | yes  |                                    |                                             |
| `created_by`            | uuid                     | yes  |                                    | FK → auth.users(id)                         |
| `approved_at`           | timestamp with time zone | yes  |                                    |                                             |
| `paid_at`               | timestamp with time zone | yes  |                                    |                                             |
| `cancelled_at`          | timestamp with time zone | yes  |                                    |                                             |
| `created_at`            | timestamp with time zone | no   | now()                              |                                             |
| `updated_at`            | timestamp with time zone | no   | now()                              |                                             |

Indexes (besides PK/unique constraints): `idx_agent_commissions_agent` (agent_id), `idx_agent_commissions_status` (status)

RLS policies:

| Policy                                 | Command | Roles  | USING                                                                                                                                   | WITH CHECK                                 |
| -------------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| agent_commissions: admin delete        | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                              |                                            |
| agent_commissions: admin insert        | INSERT  | public |                                                                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| agent_commissions: admin update        | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                              | `( SELECT private.is_admin() AS is_admin)` |
| agent_commissions: select own or admin | SELECT  | public | `(((agent_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.is_agent() AS is_agent)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `bookings`

_Created in `001_initial_schema.sql`._

| Column                | Type                     | Null | Default                   | Keys / notes                                                                                       |
| --------------------- | ------------------------ | ---- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| `id`                  | uuid                     | no   | gen_random_uuid()         | PK                                                                                                 |
| `booking_number`      | text                     | no   |                           | unique                                                                                             |
| `homeowner_id`        | uuid                     | no   |                           | FK → user_profiles(user_id)                                                                        |
| `contractor_id`       | uuid                     | yes  |                           | FK → user_profiles(user_id)                                                                        |
| `service_id`          | uuid                     | yes  |                           | FK → services(id)                                                                                  |
| `service_category`    | service_category         | no   |                           |                                                                                                    |
| `booking_type`        | booking_type             | no   | 'instant'::booking_type   |                                                                                                    |
| `status`              | booking_status           | no   | 'pending'::booking_status |                                                                                                    |
| `description`         | text                     | no   |                           |                                                                                                    |
| `address`             | text                     | no   |                           |                                                                                                    |
| `city`                | text                     | no   |                           |                                                                                                    |
| `scheduled_date`      | date                     | no   |                           |                                                                                                    |
| `scheduled_time`      | time without time zone   | no   |                           |                                                                                                    |
| `total_amount`        | numeric(12,2)            | no   |                           |                                                                                                    |
| `paid_amount`         | numeric(12,2)            | no   | 0                         |                                                                                                    |
| `razorpay_order_id`   | text                     | yes  |                           |                                                                                                    |
| `razorpay_payment_id` | text                     | yes  |                           |                                                                                                    |
| `admin_notes`         | text                     | yes  |                           |                                                                                                    |
| `cancellation_reason` | text                     | yes  |                           |                                                                                                    |
| `cancelled_at`        | timestamp with time zone | yes  |                           |                                                                                                    |
| `completed_at`        | timestamp with time zone | yes  |                           |                                                                                                    |
| `created_at`          | timestamp with time zone | no   | now()                     |                                                                                                    |
| `updated_at`          | timestamp with time zone | no   | now()                     |                                                                                                    |
| `request_id`          | uuid                     | yes  |                           | FK → renovation_requests(id)                                                                       |
| `quotation_id`        | uuid                     | yes  |                           | FK → quotations(id)                                                                                |
| `project_title`       | text                     | yes  |                           |                                                                                                    |
| `area_sqft`           | numeric(10,2)            | yes  |                           | check (((area_sqft IS NULL) OR ((area_sqft > (0)::numeric) AND (area_sqft <= (100000)::numeric)))) |
| `handover_date`       | date                     | yes  |                           |                                                                                                    |
| `warranty_months`     | integer                  | yes  |                           | check (((warranty_months IS NULL) OR ((warranty_months >= 1) AND (warranty_months <= 600))))       |
| `warranty_terms`      | text                     | yes  |                           |                                                                                                    |
| `retain_until`        | date                     | yes  |                           |                                                                                                    |

Table constraints: `bookings_amounts_nonneg` CHECK (((total_amount >= (0)::numeric) AND (paid_amount >= (0)::numeric)))

Indexes (besides PK/unique constraints): `idx_bookings_contractor` (contractor_id), `idx_bookings_created` (created_at DESC), `idx_bookings_homeowner` (homeowner_id), `idx_bookings_quotation_id` (quotation_id), `idx_bookings_request_id` (request_id), `idx_bookings_scheduled` (scheduled_date), `idx_bookings_service` (service_id), `idx_bookings_status` (status)

RLS policies:

| Policy                 | Command | Roles  | USING                                                                                                                                         | WITH CHECK                                 |
| ---------------------- | ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| bookings: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                    |                                            |
| bookings: admin insert | INSERT  | public |                                                                                                                                               | `( SELECT private.is_admin() AS is_admin)` |
| bookings: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                    | `( SELECT private.is_admin() AS is_admin)` |
| bookings: select       | SELECT  | public | `((homeowner_id = ( SELECT auth.uid() AS uid)) OR (contractor_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `contractor_applications`

_Created in `030_contractor_applications.sql`._

| Column             | Type                          | Null | Default                                  | Keys / notes        |
| ------------------ | ----------------------------- | ---- | ---------------------------------------- | ------------------- |
| `id`               | uuid                          | no   | gen_random_uuid()                        | PK                  |
| `full_name`        | text                          | no   |                                          |                     |
| `email`            | text                          | yes  |                                          |                     |
| `phone`            | text                          | no   |                                          |                     |
| `city`             | text                          | yes  |                                          |                     |
| `experience_years` | integer                       | no   | 0                                        |                     |
| `specializations`  | service_category[]            | no   | '{}'::service_category[]                 |                     |
| `message`          | text                          | yes  |                                          |                     |
| `status`           | contractor_application_status | no   | 'pending'::contractor_application_status |                     |
| `admin_notes`      | text                          | yes  |                                          |                     |
| `rejection_reason` | text                          | yes  |                                          |                     |
| `reviewed_by`      | uuid                          | yes  |                                          | FK → auth.users(id) |
| `reviewed_at`      | timestamp with time zone      | yes  |                                          |                     |
| `approved_user_id` | uuid                          | yes  |                                          | FK → auth.users(id) |
| `created_at`       | timestamp with time zone      | no   | now()                                    |                     |

Indexes (besides PK/unique constraints): `idx_contractor_applications_email` (email), `idx_contractor_applications_status` (status)

RLS policies:

| Policy                             | Command | Roles  | USING                                      | WITH CHECK                                 |
| ---------------------------------- | ------- | ------ | ------------------------------------------ | ------------------------------------------ |
| contractor_applications: admin all | ALL     | public | `( SELECT private.is_admin() AS is_admin)` | `( SELECT private.is_admin() AS is_admin)` |

#### `contractor_profiles`

_Created in `001_initial_schema.sql`._

| Column             | Type                     | Null | Default                        | Keys / notes                        |
| ------------------ | ------------------------ | ---- | ------------------------------ | ----------------------------------- |
| `id`               | uuid                     | no   | gen_random_uuid()              | PK                                  |
| `user_id`          | uuid                     | no   |                                | unique; FK → user_profiles(user_id) |
| `contractor_type`  | contractor_type          | no   | 'marketplace'::contractor_type |                                     |
| `specializations`  | service_category[]       | no   | '{}'::service_category[]       |                                     |
| `experience_years` | integer                  | no   | 0                              |                                     |
| `bio`              | text                     | yes  |                                |                                     |
| `is_verified`      | boolean                  | no   | false                          |                                     |
| `is_available`     | boolean                  | no   | true                           |                                     |
| `rating`           | numeric(3,2)             | no   | 0                              |                                     |
| `total_jobs`       | integer                  | no   | 0                              |                                     |
| `city`             | text                     | yes  |                                |                                     |
| `created_at`       | timestamp with time zone | no   | now()                          |                                     |
| `updated_at`       | timestamp with time zone | no   | now()                          |                                     |

Indexes (besides PK/unique constraints): `idx_contractor_profiles_available` (is_available), `idx_contractor_profiles_city` (city)

RLS policies:

| Policy                            | Command | Roles  | USING                                                                                                  | WITH CHECK                                                                              |
| --------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| contractor_profiles: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                             |                                                                                         |
| contractor_profiles: insert       | INSERT  | public |                                                                                                        | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |
| contractor_profiles: select       | SELECT  | public | `(is_verified OR (user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                                                                         |
| contractor_profiles: update       | UPDATE  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))`                | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |

#### `customer_properties`

_Created in `011_maintenance_core.sql`._

| Column          | Type                     | Null | Default           | Keys / notes                                                                                                                              |
| --------------- | ------------------------ | ---- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | uuid                     | no   | gen_random_uuid() | PK                                                                                                                                        |
| `user_id`       | uuid                     | no   |                   | FK → auth.users(id) ON DELETE CASCADE                                                                                                     |
| `label`         | text                     | no   | 'My home'::text   |                                                                                                                                           |
| `address_line`  | text                     | no   |                   |                                                                                                                                           |
| `locality`      | text                     | yes  |                   |                                                                                                                                           |
| `city`          | text                     | no   |                   | check ((city = ANY (ARRAY['Delhi'::text, 'Noida'::text, 'Greater Noida'::text, 'Ghaziabad'::text, 'Gurugram'::text, 'Faridabad'::text]))) |
| `pincode`       | text                     | yes  |                   | check (((pincode IS NULL) OR (pincode ~ '^[0-9]{6}$'::text)))                                                                             |
| `property_type` | text                     | yes  |                   |                                                                                                                                           |
| `area_sqft`     | numeric(10,2)            | yes  |                   | check (((area_sqft IS NULL) OR ((area_sqft > (0)::numeric) AND (area_sqft <= (100000)::numeric))))                                        |
| `booking_id`    | uuid                     | yes  |                   | FK → bookings(id) ON DELETE SET NULL                                                                                                      |
| `is_default`    | boolean                  | no   | false             |                                                                                                                                           |
| `created_at`    | timestamp with time zone | no   | now()             |                                                                                                                                           |
| `updated_at`    | timestamp with time zone | no   | now()             |                                                                                                                                           |

Indexes (besides PK/unique constraints): `idx_customer_properties_booking` (booking_id), `idx_customer_properties_user` (user_id)

RLS policies:

| Policy                          | Command | Roles  | USING                                                                                   | WITH CHECK                                                                              |
| ------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| customer_properties: delete own | DELETE  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                                                                         |
| customer_properties: insert own | INSERT  | public |                                                                                         | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |
| customer_properties: select     | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                                                                         |
| customer_properties: update own | UPDATE  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |

#### `erasure_audit_log`

_Created in `028_data_erasure.sql`._

| Column       | Type                     | Null | Default           | Keys / notes                                |
| ------------ | ------------------------ | ---- | ----------------- | ------------------------------------------- |
| `id`         | uuid                     | no   | gen_random_uuid() | PK                                          |
| `request_id` | uuid                     | no   |                   | FK → erasure_requests(id) ON DELETE CASCADE |
| `actor_id`   | uuid                     | yes  |                   | FK → auth.users(id)                         |
| `action`     | text                     | no   |                   |                                             |
| `details`    | jsonb                    | no   | '{}'::jsonb       |                                             |
| `created_at` | timestamp with time zone | no   | now()             |                                             |

Indexes (besides PK/unique constraints): none

RLS policies:

| Policy                       | Command | Roles  | USING                                      | WITH CHECK                                 |
| ---------------------------- | ------- | ------ | ------------------------------------------ | ------------------------------------------ |
| erasure_audit_log: admin all | ALL     | public | `( SELECT private.is_admin() AS is_admin)` | `( SELECT private.is_admin() AS is_admin)` |

#### `erasure_requests`

_Created in `028_data_erasure.sql`._

| Column             | Type                     | Null | Default                           | Keys / notes        |
| ------------------ | ------------------------ | ---- | --------------------------------- | ------------------- |
| `id`               | uuid                     | no   | gen_random_uuid()                 | PK                  |
| `request_number`   | text                     | no   |                                   | unique              |
| `user_id`          | uuid                     | no   |                                   | FK → auth.users(id) |
| `email_at_request` | text                     | no   |                                   |                     |
| `name_at_request`  | text                     | no   |                                   |                     |
| `status`           | erasure_request_status   | no   | 'pending'::erasure_request_status |                     |
| `customer_notes`   | text                     | yes  |                                   |                     |
| `admin_notes`      | text                     | yes  |                                   |                     |
| `rejection_reason` | text                     | yes  |                                   |                     |
| `created_at`       | timestamp with time zone | no   | now()                             |                     |
| `reviewed_at`      | timestamp with time zone | yes  |                                   |                     |
| `reviewed_by`      | uuid                     | yes  |                                   | FK → auth.users(id) |
| `approved_at`      | timestamp with time zone | yes  |                                   |                     |
| `approved_by`      | uuid                     | yes  |                                   | FK → auth.users(id) |
| `executed_at`      | timestamp with time zone | yes  |                                   |                     |
| `executed_by`      | uuid                     | yes  |                                   | FK → auth.users(id) |
| `completed_at`     | timestamp with time zone | yes  |                                   |                     |
| `deletion_summary` | jsonb                    | yes  |                                   |                     |

Table constraints: `one_active_per_user` UNIQUE NULLS NOT DISTINCT (user_id, status)

Indexes (besides PK/unique constraints): `uq_erasure_one_active` (user_id) WHERE (status = ANY (ARRAY['pending'::erasure_request_status, 'in_review'::erasure_request_status, 'approved'::erasure_request_status, 'executing'::erasure_request_status])) unique

RLS policies:

| Policy                            | Command | Roles  | USING                                      | WITH CHECK                                 |
| --------------------------------- | ------- | ------ | ------------------------------------------ | ------------------------------------------ |
| erasure_requests: admin all       | ALL     | public | `( SELECT private.is_admin() AS is_admin)` | `( SELECT private.is_admin() AS is_admin)` |
| erasure_requests: customer select | SELECT  | public | `(user_id = ( SELECT auth.uid() AS uid))`  |                                            |

#### `maintenance_payments`

_Created in `011_maintenance_core.sql`._

| Column                | Type                     | Null | Default                   | Keys / notes                                                             |
| --------------------- | ------------------------ | ---- | ------------------------- | ------------------------------------------------------------------------ |
| `id`                  | uuid                     | no   | gen_random_uuid()         | PK                                                                       |
| `user_id`             | uuid                     | no   |                           | FK → auth.users(id)                                                      |
| `kind`                | text                     | no   |                           | check ((kind = ANY (ARRAY['membership'::text, 'request_charge'::text]))) |
| `subscription_id`     | uuid                     | yes  |                           | FK → maintenance_subscriptions(id)                                       |
| `request_id`          | uuid                     | yes  |                           | FK → maintenance_requests(id)                                            |
| `razorpay_order_id`   | text                     | no   |                           | unique                                                                   |
| `razorpay_payment_id` | text                     | yes  |                           |                                                                          |
| `razorpay_signature`  | text                     | yes  |                           |                                                                          |
| `amount`              | numeric(12,2)            | no   |                           | check ((amount > (0)::numeric))                                          |
| `currency`            | text                     | no   | 'INR'::text               |                                                                          |
| `status`              | payment_status           | no   | 'created'::payment_status |                                                                          |
| `description`         | text                     | yes  |                           |                                                                          |
| `raw_webhook_payload` | jsonb                    | yes  |                           |                                                                          |
| `created_at`          | timestamp with time zone | no   | now()                     |                                                                          |
| `updated_at`          | timestamp with time zone | no   | now()                     |                                                                          |
| `method`              | text                     | no   | 'razorpay'::text          | check ((method = ANY (ARRAY['razorpay'::text, 'offline'::text])))        |
| `reference`           | text                     | yes  |                           |                                                                          |
| `recorded_by`         | uuid                     | yes  |                           | FK → auth.users(id)                                                      |

Table constraints: `maintenance_payments_check` CHECK ((((kind = 'membership'::text) AND (subscription_id IS NOT NULL) AND (request_id IS NULL)) OR ((kind = 'request_charge'::text) AND (request_id IS NOT NULL) AND (subscription_id IS NULL))))

Indexes (besides PK/unique constraints): `idx_mpay_payment_id` (razorpay_payment_id), `idx_mpay_recorded_by` (recorded_by), `idx_mpay_request` (request_id), `idx_mpay_subscription` (subscription_id), `idx_mpay_user` (user_id, created_at DESC)

RLS policies:

| Policy                             | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| ---------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| maintenance_payments: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| maintenance_payments: admin insert | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_payments: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_payments: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `maintenance_plans`

_Created in `011_maintenance_core.sql`._

| Column                          | Type                          | Null | Default                               | Keys / notes                                                                             |
| ------------------------------- | ----------------------------- | ---- | ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `id`                            | uuid                          | no   | gen_random_uuid()                     | PK                                                                                       |
| `code`                          | text                          | no   |                                       | unique                                                                                   |
| `name`                          | text                          | no   |                                       |                                                                                          |
| `tagline`                       | text                          | yes  |                                       |                                                                                          |
| `description`                   | text                          | no   | ''::text                              |                                                                                          |
| `annual_price`                  | numeric(12,2)                 | yes  |                                       | check (((annual_price IS NULL) OR (annual_price >= (0)::numeric)))                       |
| `monthly_price`                 | numeric(12,2)                 | yes  |                                       | check (((monthly_price IS NULL) OR (monthly_price >= (0)::numeric)))                     |
| `term_months`                   | integer                       | no   | 12                                    | check (((term_months >= 1) AND (term_months <= 36)))                                     |
| `included_visits`               | integer                       | no   | 0                                     | check ((included_visits >= 0))                                                           |
| `inspection_frequency_per_year` | integer                       | no   | 0                                     | check (((inspection_frequency_per_year >= 0) AND (inspection_frequency_per_year <= 12))) |
| `discount_percent`              | numeric(5,2)                  | no   | 0                                     | check (((discount_percent >= (0)::numeric) AND (discount_percent <= (100)::numeric)))    |
| `service_credit_amount`         | numeric(12,2)                 | no   | 0                                     | check ((service_credit_amount >= (0)::numeric))                                          |
| `max_benefit_per_service`       | numeric(12,2)                 | yes  |                                       | check (((max_benefit_per_service IS NULL) OR (max_benefit_per_service >= (0)::numeric))) |
| `max_annual_benefit`            | numeric(12,2)                 | yes  |                                       | check (((max_annual_benefit IS NULL) OR (max_annual_benefit >= (0)::numeric)))           |
| `eligible_categories`           | maintenance_category[]        | no   | '{}'::maintenance_category[]          |                                                                                          |
| `labour_included`               | boolean                       | no   | false                                 |                                                                                          |
| `parts_included`                | boolean                       | no   | false                                 |                                                                                          |
| `priority_booking`              | boolean                       | no   | false                                 |                                                                                          |
| `priority_support`              | boolean                       | no   | false                                 |                                                                                          |
| `emergency_support`             | maintenance_emergency_support | no   | 'none'::maintenance_emergency_support |                                                                                          |
| `emergency_notes`               | text                          | yes  |                                       |                                                                                          |
| `benefits`                      | text[]                        | no   | '{}'::text[]                          |                                                                                          |
| `exclusions`                    | text[]                        | no   | '{}'::text[]                          |                                                                                          |
| `eligibility_notes`             | text                          | yes  |                                       |                                                                                          |
| `requires_homeserve_project`    | boolean                       | no   | false                                 |                                                                                          |
| `is_active`                     | boolean                       | no   | false                                 |                                                                                          |
| `sort_order`                    | integer                       | no   | 0                                     |                                                                                          |
| `created_at`                    | timestamp with time zone      | no   | now()                                 |                                                                                          |
| `updated_at`                    | timestamp with time zone      | no   | now()                                 |                                                                                          |

Indexes (besides PK/unique constraints): none

RLS policies:

| Policy                          | Command | Roles  | USING                                                     | WITH CHECK                                 |
| ------------------------------- | ------- | ------ | --------------------------------------------------------- | ------------------------------------------ |
| maintenance_plans: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                |                                            |
| maintenance_plans: admin insert | INSERT  | public |                                                           | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_plans: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_plans: select       | SELECT  | public | `(is_active OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `maintenance_request_events`

_Created in `011_maintenance_core.sql`._

| Column                | Type                       | Null | Default           | Keys / notes                                                                                                                                                                                                                 |
| --------------------- | -------------------------- | ---- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | uuid                       | no   | gen_random_uuid() | PK                                                                                                                                                                                                                           |
| `request_id`          | uuid                       | no   |                   | FK → maintenance_requests(id) ON DELETE CASCADE                                                                                                                                                                              |
| `actor_id`            | uuid                       | yes  |                   | FK → auth.users(id)                                                                                                                                                                                                          |
| `actor_role`          | text                       | no   |                   | check ((actor_role = ANY (ARRAY['customer'::text, 'homeserve'::text, 'system'::text])))                                                                                                                                      |
| `event_type`          | text                       | no   |                   | check ((event_type = ANY (ARRAY['created'::text, 'status_change'::text, 'message'::text, 'note'::text, 'assignment'::text, 'visit'::text, 'charges'::text, 'materials'::text, 'benefit'::text, 'payment'::text, 'media'::tex |
| `from_status`         | maintenance_request_status | yes  |                   |                                                                                                                                                                                                                              |
| `to_status`           | maintenance_request_status | yes  |                   |                                                                                                                                                                                                                              |
| `body`                | text                       | yes  |                   |                                                                                                                                                                                                                              |
| `visible_to_customer` | boolean                    | no   | true              |                                                                                                                                                                                                                              |
| `metadata`            | jsonb                      | no   | '{}'::jsonb       |                                                                                                                                                                                                                              |
| `created_at`          | timestamp with time zone   | no   | now()             |                                                                                                                                                                                                                              |

Indexes (besides PK/unique constraints): `idx_mevent_actor` (actor_id), `idx_mevent_request` (request_id, created_at)

RLS policies:

| Policy                                   | Command | Roles  | USING                                                                                                                                                                                                                    | WITH CHECK                                 |
| ---------------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| maintenance_request_events: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                               |                                            |
| maintenance_request_events: admin insert | INSERT  | public |                                                                                                                                                                                                                          | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_request_events: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                               | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_request_events: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (visible_to_customer AND (request_id IN ( SELECT maintenance_requests.id FROM maintenance_requests WHERE (maintenance_requests.user_id = ( SELECT auth.uid() AS uid))))))` |                                            |

#### `maintenance_request_media`

_Created in `011_maintenance_core.sql`._

| Column                | Type                     | Null | Default                | Keys / notes                                                                                            |
| --------------------- | ------------------------ | ---- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `id`                  | uuid                     | no   | gen_random_uuid()      | PK                                                                                                      |
| `request_id`          | uuid                     | no   |                        | FK → maintenance_requests(id) ON DELETE CASCADE                                                         |
| `storage_path`        | text                     | no   |                        | unique                                                                                                  |
| `kind`                | text                     | no   | 'customer_photo'::text | check ((kind = ANY (ARRAY['customer_photo'::text, 'before'::text, 'after'::text, 'completion'::text]))) |
| `caption`             | text                     | yes  |                        |                                                                                                         |
| `visible_to_customer` | boolean                  | no   | true                   |                                                                                                         |
| `uploaded_by`         | uuid                     | yes  |                        | FK → auth.users(id)                                                                                     |
| `created_at`          | timestamp with time zone | no   | now()                  |                                                                                                         |

Indexes (besides PK/unique constraints): `idx_mmedia_request` (request_id), `idx_mmedia_uploader` (uploaded_by)

RLS policies:

| Policy                                       | Command | Roles  | USING                                                                                                                                                                                                                    | WITH CHECK                                 |
| -------------------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| maintenance_request_media: admin delete      | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                               |                                            |
| maintenance_request_media: admin insert      | INSERT  | public |                                                                                                                                                                                                                          | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_request_media: admin update      | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                               | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_request_media: select            | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (visible_to_customer AND (request_id IN ( SELECT maintenance_requests.id FROM maintenance_requests WHERE (maintenance_requests.user_id = ( SELECT auth.uid() AS uid))))))` |                                            |
| maintenance_request_media: technician select | SELECT  | public | `(request_id IN ( SELECT maintenance_visits.request_id FROM maintenance_visits WHERE (maintenance_visits.technician_id = ( SELECT auth.uid() AS uid))))`                                                                 |                                            |

#### `maintenance_requests`

_Created in `011_maintenance_core.sql`._

| Column                   | Type                       | Null | Default                                 | Keys / notes                                                                                                                           |
| ------------------------ | -------------------------- | ---- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                     | uuid                       | no   | gen_random_uuid()                       | PK                                                                                                                                     |
| `request_number`         | text                       | no   |                                         | unique                                                                                                                                 |
| `user_id`                | uuid                       | no   |                                         | FK → auth.users(id)                                                                                                                    |
| `service_id`             | uuid                       | no   |                                         | FK → maintenance_services(id)                                                                                                          |
| `category`               | maintenance_category       | no   |                                         |                                                                                                                                        |
| `property_id`            | uuid                       | no   |                                         | FK → customer_properties(id)                                                                                                           |
| `address_snapshot`       | text                       | no   |                                         |                                                                                                                                        |
| `city`                   | text                       | no   |                                         |                                                                                                                                        |
| `booking_id`             | uuid                       | yes  |                                         | FK → bookings(id) ON DELETE SET NULL                                                                                                   |
| `subscription_id`        | uuid                       | yes  |                                         | FK → maintenance_subscriptions(id)                                                                                                     |
| `status`                 | maintenance_request_status | no   | 'requested'::maintenance_request_status |                                                                                                                                        |
| `urgency`                | text                       | no   | 'routine'::text                         | check ((urgency = ANY (ARRAY['routine'::text, 'urgent'::text])))                                                                       |
| `description`            | text                       | no   |                                         |                                                                                                                                        |
| `preferred_date`         | date                       | yes  |                                         |                                                                                                                                        |
| `preferred_slot`         | text                       | yes  |                                         | check (((preferred_slot IS NULL) OR (preferred_slot = ANY (ARRAY['morning'::text, 'afternoon'::text, 'evening'::text, 'any'::text])))) |
| `assigned_to`            | uuid                       | yes  |                                         | FK → auth.users(id)                                                                                                                    |
| `team_label`             | text                       | yes  |                                         |                                                                                                                                        |
| `visit_fee`              | numeric(12,2)              | no   | 0                                       | check ((visit_fee >= (0)::numeric))                                                                                                    |
| `labour_charge`          | numeric(12,2)              | no   | 0                                       | check ((labour_charge >= (0)::numeric))                                                                                                |
| `materials_cost`         | numeric(12,2)              | no   | 0                                       | check ((materials_cost >= (0)::numeric))                                                                                               |
| `materials`              | jsonb                      | no   | '[]'::jsonb                             |                                                                                                                                        |
| `membership_discount`    | numeric(12,2)              | no   | 0                                       | check ((membership_discount >= (0)::numeric))                                                                                          |
| `membership_credit_used` | numeric(12,2)              | no   | 0                                       | check ((membership_credit_used >= (0)::numeric))                                                                                       |
| `amount_due`             | numeric(12,2)              | no   | 0                                       | check ((amount_due >= (0)::numeric))                                                                                                   |
| `payment_status`         | text                       | no   | 'not_required'::text                    | check ((payment_status = ANY (ARRAY['not_required'::text, 'pending'::text, 'paid'::text, 'waived'::text])))                            |
| `paid_at`                | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `completion_summary`     | text                       | yes  |                                         |                                                                                                                                        |
| `confirmed_at`           | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `completed_at`           | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `customer_confirmed_at`  | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `closed_at`              | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `cancelled_at`           | timestamp with time zone   | yes  |                                         |                                                                                                                                        |
| `cancellation_reason`    | text                       | yes  |                                         |                                                                                                                                        |
| `created_at`             | timestamp with time zone   | no   | now()                                   |                                                                                                                                        |
| `updated_at`             | timestamp with time zone   | no   | now()                                   |                                                                                                                                        |
| `retain_until`           | date                       | yes  |                                         |                                                                                                                                        |

Indexes (besides PK/unique constraints): `idx_mreq_assigned` (assigned_to), `idx_mreq_booking` (booking_id), `idx_mreq_property` (property_id), `idx_mreq_service` (service_id), `idx_mreq_status` (status, created_at DESC), `idx_mreq_subscription` (subscription_id), `idx_mreq_user` (user_id, created_at DESC)

RLS policies:

| Policy                                  | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| --------------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| maintenance_requests: admin delete      | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| maintenance_requests: admin insert      | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_requests: admin update      | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_requests: select            | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |
| maintenance_requests: technician select | SELECT  | public | `private.is_assigned_technician(id)`                                                    |                                            |

#### `maintenance_services`

_Created in `011_maintenance_core.sql`._

| Column                  | Type                     | Null | Default           | Keys / notes                                                                                                     |
| ----------------------- | ------------------------ | ---- | ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `id`                    | uuid                     | no   | gen_random_uuid() | PK                                                                                                               |
| `slug`                  | text                     | no   |                   | unique                                                                                                           |
| `category`              | maintenance_category     | no   |                   |                                                                                                                  |
| `name`                  | text                     | no   |                   |                                                                                                                  |
| `summary`               | text                     | no   |                   |                                                                                                                  |
| `description`           | text                     | no   |                   |                                                                                                                  |
| `inclusions`            | text[]                   | no   | '{}'::text[]      |                                                                                                                  |
| `exclusions`            | text[]                   | no   | '{}'::text[]      |                                                                                                                  |
| `indicative_price_from` | numeric(12,2)            | yes  |                   | check (((indicative_price_from IS NULL) OR (indicative_price_from >= (0)::numeric)))                             |
| `indicative_price_to`   | numeric(12,2)            | yes  |                   | check (((indicative_price_to IS NULL) OR (indicative_price_to >= (0)::numeric)))                                 |
| `price_unit`            | text                     | no   | 'per_visit'::text | check ((price_unit = ANY (ARRAY['per_visit'::text, 'per_unit'::text, 'per_sqft'::text, 'on_inspection'::text]))) |
| `price_note`            | text                     | yes  |                   |                                                                                                                  |
| `photos_helpful`        | boolean                  | no   | true              |                                                                                                                  |
| `membership_eligible`   | boolean                  | no   | true              |                                                                                                                  |
| `is_active`             | boolean                  | no   | true              |                                                                                                                  |
| `sort_order`            | integer                  | no   | 0                 |                                                                                                                  |
| `created_at`            | timestamp with time zone | no   | now()             |                                                                                                                  |
| `updated_at`            | timestamp with time zone | no   | now()             |                                                                                                                  |

Table constraints: `maintenance_services_check` CHECK (((indicative_price_to IS NULL) OR (indicative_price_from IS NULL) OR (indicative_price_to >= indicative_price_from)))

Indexes (besides PK/unique constraints): `idx_maintenance_services_active` (is_active, sort_order), `idx_maintenance_services_category` (category)

RLS policies:

| Policy                             | Command | Roles  | USING                                                     | WITH CHECK                                 |
| ---------------------------------- | ------- | ------ | --------------------------------------------------------- | ------------------------------------------ |
| maintenance_services: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                |                                            |
| maintenance_services: admin insert | INSERT  | public |                                                           | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_services: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_services: select       | SELECT  | public | `(is_active OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `maintenance_subscriptions`

_Created in `011_maintenance_core.sql`._

| Column                     | Type                     | Null | Default                              | Keys / notes                         |
| -------------------------- | ------------------------ | ---- | ------------------------------------ | ------------------------------------ |
| `id`                       | uuid                     | no   | gen_random_uuid()                    | PK                                   |
| `user_id`                  | uuid                     | no   |                                      | FK → auth.users(id)                  |
| `plan_id`                  | uuid                     | no   |                                      | FK → maintenance_plans(id)           |
| `property_id`              | uuid                     | no   |                                      | FK → customer_properties(id)         |
| `status`                   | membership_status        | no   | 'pending_payment'::membership_status |                                      |
| `plan_snapshot`            | jsonb                    | no   |                                      |                                      |
| `price_paid`               | numeric(12,2)            | no   |                                      | check ((price_paid >= (0)::numeric)) |
| `start_date`               | date                     | yes  |                                      |                                      |
| `end_date`                 | date                     | yes  |                                      |                                      |
| `renewed_from_id`          | uuid                     | yes  |                                      | FK → maintenance_subscriptions(id)   |
| `cancel_at_period_end`     | boolean                  | no   | false                                |                                      |
| `cancelled_at`             | timestamp with time zone | yes  |                                      |                                      |
| `cancellation_reason`      | text                     | yes  |                                      |                                      |
| `renewal_reminder_sent_at` | timestamp with time zone | yes  |                                      |                                      |
| `expiry_notice_sent_at`    | timestamp with time zone | yes  |                                      |                                      |
| `razorpay_subscription_id` | text                     | yes  |                                      |                                      |
| `created_by`               | uuid                     | yes  |                                      | FK → auth.users(id)                  |
| `created_at`               | timestamp with time zone | no   | now()                                |                                      |
| `updated_at`               | timestamp with time zone | no   | now()                                |                                      |

Indexes (besides PK/unique constraints): `idx_msub_created_by` (created_by), `idx_msub_plan` (plan_id), `idx_msub_property` (property_id), `idx_msub_renewed_from` (renewed_from_id), `idx_msub_status_end` (status, end_date), `idx_msub_user` (user_id), `uq_msub_active_per_property` (property_id) WHERE (status = 'active'::membership_status) unique, `uq_msub_pending_per_property` (property_id) WHERE (status = 'pending_payment'::membership_status) unique, `uq_msub_upcoming_per_property` (property_id) WHERE (status = 'upcoming'::membership_status) unique

RLS policies:

| Policy                                  | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| --------------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| maintenance_subscriptions: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| maintenance_subscriptions: admin insert | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_subscriptions: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_subscriptions: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `maintenance_visits`

_Created in `011_maintenance_core.sql`._

| Column           | Type                     | Null | Default                               | Keys / notes                                                                                          |
| ---------------- | ------------------------ | ---- | ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`             | uuid                     | no   | gen_random_uuid()                     | PK                                                                                                    |
| `request_id`     | uuid                     | no   |                                       | FK → maintenance_requests(id) ON DELETE CASCADE                                                       |
| `scheduled_date` | date                     | no   |                                       |                                                                                                       |
| `time_window`    | text                     | no   | 'any'::text                           | check ((time_window = ANY (ARRAY['morning'::text, 'afternoon'::text, 'evening'::text, 'any'::text]))) |
| `status`         | maintenance_visit_status | no   | 'scheduled'::maintenance_visit_status |                                                                                                       |
| `notes`          | text                     | yes  |                                       |                                                                                                       |
| `completed_at`   | timestamp with time zone | yes  |                                       |                                                                                                       |
| `created_by`     | uuid                     | yes  |                                       | FK → auth.users(id)                                                                                   |
| `created_at`     | timestamp with time zone | no   | now()                                 |                                                                                                       |
| `updated_at`     | timestamp with time zone | no   | now()                                 |                                                                                                       |
| `technician_id`  | uuid                     | yes  |                                       | FK → auth.users(id)                                                                                   |

Indexes (besides PK/unique constraints): `idx_mvisit_created_by` (created_by), `idx_mvisit_date` (scheduled_date, status), `idx_mvisit_request` (request_id), `idx_mvisit_technician` (technician_id)

RLS policies:

| Policy                                | Command | Roles  | USING                                                                                                                                                                                          | WITH CHECK                                 |
| ------------------------------------- | ------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| maintenance_visits: admin delete      | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                     |                                            |
| maintenance_visits: admin insert      | INSERT  | public |                                                                                                                                                                                                | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_visits: admin update      | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                     | `( SELECT private.is_admin() AS is_admin)` |
| maintenance_visits: select            | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (request_id IN ( SELECT maintenance_requests.id FROM maintenance_requests WHERE (maintenance_requests.user_id = ( SELECT auth.uid() AS uid)))))` |                                            |
| maintenance_visits: technician select | SELECT  | public | `(technician_id = ( SELECT auth.uid() AS uid))`                                                                                                                                                |                                            |

#### `milestones`

_Created in `001_initial_schema.sql`._

| Column             | Type                     | Null | Default                     | Keys / notes                        |
| ------------------ | ------------------------ | ---- | --------------------------- | ----------------------------------- |
| `id`               | uuid                     | no   | gen_random_uuid()           | PK                                  |
| `booking_id`       | uuid                     | no   |                             | FK → bookings(id) ON DELETE CASCADE |
| `milestone_number` | smallint                 | no   |                             |                                     |
| `title`            | text                     | no   |                             |                                     |
| `description`      | text                     | yes  |                             |                                     |
| `percentage`       | smallint                 | no   |                             |                                     |
| `amount`           | numeric(12,2)            | no   |                             | check ((amount >= (0)::numeric))    |
| `status`           | milestone_status         | no   | 'pending'::milestone_status |                                     |
| `completed_at`     | timestamp with time zone | yes  |                             |                                     |
| `approved_at`      | timestamp with time zone | yes  |                             |                                     |
| `notes`            | text                     | yes  |                             |                                     |

Table constraints: `milestones_booking_id_milestone_number_key` UNIQUE (booking_id, milestone_number)

Indexes (besides PK/unique constraints): `idx_milestones_booking` (booking_id), `idx_milestones_status` (status)

RLS policies:

| Policy                   | Command | Roles  | USING                                                                                                                                                                                                                       | WITH CHECK                                 |
| ------------------------ | ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| milestones: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                  |                                            |
| milestones: admin insert | INSERT  | public |                                                                                                                                                                                                                             | `( SELECT private.is_admin() AS is_admin)` |
| milestones: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                  | `( SELECT private.is_admin() AS is_admin)` |
| milestones: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (booking_id IN ( SELECT bookings.id FROM bookings WHERE ((bookings.homeowner_id = ( SELECT auth.uid() AS uid)) OR (bookings.contractor_id = ( SELECT auth.uid() AS uid))))))` |                                            |

#### `notification_logs`

_Created in `001_initial_schema.sql`._

| Column           | Type                     | Null | Default           | Keys / notes                                                                  |
| ---------------- | ------------------------ | ---- | ----------------- | ----------------------------------------------------------------------------- |
| `id`             | uuid                     | no   | gen_random_uuid() | PK                                                                            |
| `user_id`        | uuid                     | no   |                   | FK → auth.users(id)                                                           |
| `booking_id`     | uuid                     | yes  |                   | FK → bookings(id)                                                             |
| `event`          | notification_event       | no   |                   |                                                                               |
| `channel`        | notification_channel     | no   |                   |                                                                               |
| `recipient`      | text                     | no   |                   |                                                                               |
| `status`         | text                     | no   | 'pending'::text   | check ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text]))) |
| `provider_id`    | text                     | yes  |                   |                                                                               |
| `error`          | text                     | yes  |                   |                                                                               |
| `sent_at`        | timestamp with time zone | yes  |                   |                                                                               |
| `created_at`     | timestamp with time zone | no   | now()             |                                                                               |
| `read_at`        | timestamp with time zone | yes  |                   |                                                                               |
| `reference_type` | text                     | yes  |                   |                                                                               |
| `reference_id`   | uuid                     | yes  |                   |                                                                               |

Indexes (besides PK/unique constraints): `idx_notification_logs_booking` (booking_id), `idx_notification_logs_event` (event), `idx_notification_logs_reference` (reference_type, reference_id), `idx_notification_logs_unread` (user_id) WHERE (read_at IS NULL), `idx_notification_logs_user` (user_id)

RLS policies:

| Policy                          | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| ------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| notification_logs: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| notification_logs: admin insert | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| notification_logs: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| notification_logs: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `payments`

_Created in `001_initial_schema.sql`._

| Column                | Type                     | Null | Default                   | Keys / notes                    |
| --------------------- | ------------------------ | ---- | ------------------------- | ------------------------------- |
| `id`                  | uuid                     | no   | gen_random_uuid()         | PK                              |
| `booking_id`          | uuid                     | no   |                           | FK → bookings(id)               |
| `milestone_id`        | uuid                     | yes  |                           | FK → milestones(id)             |
| `razorpay_order_id`   | text                     | no   |                           | unique                          |
| `razorpay_payment_id` | text                     | yes  |                           |                                 |
| `amount`              | numeric(12,2)            | no   |                           | check ((amount > (0)::numeric)) |
| `currency`            | text                     | no   | 'INR'::text               |                                 |
| `status`              | payment_status           | no   | 'created'::payment_status |                                 |
| `payment_type`        | payment_type             | no   |                           |                                 |
| `razorpay_signature`  | text                     | yes  |                           |                                 |
| `raw_webhook_payload` | jsonb                    | yes  |                           |                                 |
| `created_at`          | timestamp with time zone | no   | now()                     |                                 |
| `updated_at`          | timestamp with time zone | no   | now()                     |                                 |

Indexes (besides PK/unique constraints): `idx_payments_booking` (booking_id), `idx_payments_milestone` (milestone_id), `idx_payments_razorpay_payment` (razorpay_payment_id), `idx_payments_status` (status), `payments_booking_payment_type_key` (booking_id, payment_type) unique

RLS policies:

| Policy                 | Command | Roles  | USING                                                                                                                                                           | WITH CHECK                                 |
| ---------------------- | ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| payments: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                      |                                            |
| payments: admin insert | INSERT  | public |                                                                                                                                                                 | `( SELECT private.is_admin() AS is_admin)` |
| payments: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                      | `( SELECT private.is_admin() AS is_admin)` |
| payments: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (booking_id IN ( SELECT bookings.id FROM bookings WHERE (bookings.homeowner_id = ( SELECT auth.uid() AS uid)))))` |                                            |

#### `project_messages`

_Created in `004_project_updates.sql`._

| Column            | Type                     | Null | Default           | Keys / notes                        |
| ----------------- | ------------------------ | ---- | ----------------- | ----------------------------------- |
| `id`              | uuid                     | no   | gen_random_uuid() | PK                                  |
| `booking_id`      | uuid                     | no   |                   | FK → bookings(id) ON DELETE CASCADE |
| `sender`          | message_sender           | no   |                   |                                     |
| `sender_id`       | uuid                     | no   |                   | FK → auth.users(id)                 |
| `body`            | text                     | yes  |                   |                                     |
| `attachment_urls` | text[]                   | no   | '{}'::text[]      |                                     |
| `is_read`         | boolean                  | no   | false             |                                     |
| `created_at`      | timestamp with time zone | no   | now()             |                                     |

Indexes (besides PK/unique constraints): `idx_project_messages_booking` (booking_id), `idx_project_messages_created` (created_at), `idx_project_messages_sender` (sender_id)

RLS policies:

| Policy                         | Command | Roles  | USING                                                                                                                                                           | WITH CHECK                                                                                                                                                                                                                                                 |
| ------------------------------ | ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| project_messages: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                      |                                                                                                                                                                                                                                                            |
| project_messages: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                      | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                                                 |
| project_messages: insert       | INSERT  | public |                                                                                                                                                                 | `(( SELECT private.is_admin() AS is_admin) OR ((sender = 'homeowner'::message_sender) AND (sender_id = ( SELECT auth.uid() AS uid)) AND (booking_id IN ( SELECT bookings.id FROM bookings WHERE (bookings.homeowner_id = ( SELECT auth.uid() AS uid))))))` |
| project_messages: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (booking_id IN ( SELECT bookings.id FROM bookings WHERE (bookings.homeowner_id = ( SELECT auth.uid() AS uid)))))` |                                                                                                                                                                                                                                                            |

#### `project_photos`

_Created in `027_project_photos.sql`._

| Column                | Type                     | Null | Default           | Keys / notes                                                                                                         |
| --------------------- | ------------------------ | ---- | ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `id`                  | uuid                     | no   | gen_random_uuid() | PK                                                                                                                   |
| `booking_id`          | uuid                     | no   |                   | FK → bookings(id) ON DELETE CASCADE                                                                                  |
| `update_id`           | uuid                     | yes  |                   | FK → project_updates(id) ON DELETE SET NULL                                                                          |
| `storage_path`        | text                     | no   |                   | unique                                                                                                               |
| `kind`                | text                     | no   | 'progress'::text  | check ((kind = ANY (ARRAY['before'::text, 'progress'::text, 'milestone'::text, 'after'::text, 'completion'::text]))) |
| `caption`             | text                     | yes  |                   |                                                                                                                      |
| `visible_to_customer` | boolean                  | no   | true              |                                                                                                                      |
| `uploaded_by`         | uuid                     | yes  |                   | FK → auth.users(id)                                                                                                  |
| `created_at`          | timestamp with time zone | no   | now()             |                                                                                                                      |

Indexes (besides PK/unique constraints): `idx_project_photos_booking` (booking_id), `idx_project_photos_update` (update_id), `idx_project_photos_uploader` (uploaded_by)

RLS policies:

| Policy                         | Command | Roles  | USING                                                                                                                                       | WITH CHECK                                 |
| ------------------------------ | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| project_photos: admin all      | ALL     | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                  | `( SELECT private.is_admin() AS is_admin)` |
| project_photos: homeowner read | SELECT  | public | `(visible_to_customer AND (booking_id IN ( SELECT bookings.id FROM bookings WHERE (bookings.homeowner_id = ( SELECT auth.uid() AS uid)))))` |                                            |

#### `project_updates`

_Created in `004_project_updates.sql`._

| Column        | Type                     | Null | Default                     | Keys / notes                        |
| ------------- | ------------------------ | ---- | --------------------------- | ----------------------------------- |
| `id`          | uuid                     | no   | gen_random_uuid()           | PK                                  |
| `booking_id`  | uuid                     | no   |                             | FK → bookings(id) ON DELETE CASCADE |
| `category`    | update_category          | no   | 'progress'::update_category |                                     |
| `title`       | text                     | yes  |                             |                                     |
| `description` | text                     | yes  |                             |                                     |
| `photo_urls`  | text[]                   | no   | '{}'::text[]                |                                     |
| `created_by`  | uuid                     | yes  |                             | FK → auth.users(id)                 |
| `is_public`   | boolean                  | no   | true                        |                                     |
| `created_at`  | timestamp with time zone | no   | now()                       |                                     |
| `updated_at`  | timestamp with time zone | no   | now()                       |                                     |

Indexes (besides PK/unique constraints): `idx_project_updates_booking` (booking_id), `idx_project_updates_created` (created_at DESC), `idx_project_updates_created_by` (created_by)

RLS policies:

| Policy                        | Command | Roles  | USING                                                                                                                                                                           | WITH CHECK                                 |
| ----------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| project_updates: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                      |                                            |
| project_updates: admin insert | INSERT  | public |                                                                                                                                                                                 | `( SELECT private.is_admin() AS is_admin)` |
| project_updates: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                      | `( SELECT private.is_admin() AS is_admin)` |
| project_updates: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (is_public AND (booking_id IN ( SELECT bookings.id FROM bookings WHERE (bookings.homeowner_id = ( SELECT auth.uid() AS uid))))))` |                                            |

#### `quotations`

_Created in `002_renovation_requests.sql`._

| Column                 | Type                     | Null | Default                   | Keys / notes                                                                                                               |
| ---------------------- | ------------------------ | ---- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `id`                   | uuid                     | no   | gen_random_uuid()         | PK                                                                                                                         |
| `quotation_number`     | text                     | no   |                           | unique                                                                                                                     |
| `request_id`           | uuid                     | no   |                           | FK → renovation_requests(id)                                                                                               |
| `site_visit_id`        | uuid                     | yes  |                           | FK → site_visits(id)                                                                                                       |
| `customer_name`        | text                     | no   |                           |                                                                                                                            |
| `customer_mobile`      | text                     | no   |                           |                                                                                                                            |
| `customer_email`       | text                     | yes  |                           |                                                                                                                            |
| `project_address`      | text                     | no   |                           |                                                                                                                            |
| `project_title`        | text                     | no   |                           |                                                                                                                            |
| `project_scope`        | text                     | yes  |                           |                                                                                                                            |
| `line_items`           | jsonb                    | no   | '[]'::jsonb               |                                                                                                                            |
| `subtotal`             | numeric(12,2)            | no   | 0                         |                                                                                                                            |
| `gst_rate`             | numeric(5,2)             | no   | 18                        |                                                                                                                            |
| `gst_amount`           | numeric(12,2)            | no   | 0                         |                                                                                                                            |
| `discount_amount`      | numeric(12,2)            | no   | 0                         |                                                                                                                            |
| `total_amount`         | numeric(12,2)            | no   | 0                         |                                                                                                                            |
| `payment_schedule`     | jsonb                    | no   | '[]'::jsonb               |                                                                                                                            |
| `status`               | quotation_status         | no   | 'draft'::quotation_status |                                                                                                                            |
| `validity_days`        | integer                  | no   | 30                        |                                                                                                                            |
| `terms_and_conditions` | text                     | yes  |                           |                                                                                                                            |
| `notes`                | text                     | yes  |                           |                                                                                                                            |
| `accepted_at`          | timestamp with time zone | yes  |                           |                                                                                                                            |
| `rejected_at`          | timestamp with time zone | yes  |                           |                                                                                                                            |
| `rejection_reason`     | text                     | yes  |                           |                                                                                                                            |
| `created_by`           | uuid                     | yes  |                           | FK → auth.users(id)                                                                                                        |
| `created_at`           | timestamp with time zone | no   | now()                     |                                                                                                                            |
| `updated_at`           | timestamp with time zone | no   | now()                     |                                                                                                                            |
| `sent_at`              | timestamp with time zone | yes  |                           |                                                                                                                            |
| `viewed_at`            | timestamp with time zone | yes  |                           |                                                                                                                            |
| `project_area_sqft`    | numeric(10,2)            | yes  |                           | check (((project_area_sqft IS NULL) OR ((project_area_sqft > (0)::numeric) AND (project_area_sqft <= (100000)::numeric)))) |

Indexes (besides PK/unique constraints): `idx_quotations_created` (created_at DESC), `idx_quotations_created_by` (created_by), `idx_quotations_request` (request_id), `idx_quotations_site_visit` (site_visit_id), `idx_quotations_status` (status)

RLS policies:

| Policy                   | Command | Roles  | USING                                                                                                                                                                                                                                                                          | WITH CHECK                                                                                                                                                                                  |
| ------------------------ | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| quotations: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                                                                     |                                                                                                                                                                                             |
| quotations: admin insert | INSERT  | public |                                                                                                                                                                                                                                                                                | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                  |
| quotations: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR ((status <> 'draft'::quotation_status) AND (request_id IN ( SELECT renovation_requests.id FROM renovation_requests WHERE (renovation_requests.user_id = ( SELECT auth.uid() AS uid))))))`                                        |                                                                                                                                                                                             |
| quotations: update       | UPDATE  | public | `(( SELECT private.is_admin() AS is_admin) OR ((status = ANY (ARRAY['sent'::quotation_status, 'viewed'::quotation_status])) AND (request_id IN ( SELECT renovation_requests.id FROM renovation_requests WHERE (renovation_requests.user_id = ( SELECT auth.uid() AS uid))))))` | `(( SELECT private.is_admin() AS is_admin) OR (request_id IN ( SELECT renovation_requests.id FROM renovation_requests WHERE (renovation_requests.user_id = ( SELECT auth.uid() AS uid)))))` |

#### `renovation_requests`

_Created in `002_renovation_requests.sql`._

| Column                      | Type                     | Null | Default                  | Keys / notes                                                                                                                      |
| --------------------------- | ------------------------ | ---- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | uuid                     | no   | gen_random_uuid()        | PK                                                                                                                                |
| `request_number`            | text                     | no   |                          | unique                                                                                                                            |
| `city`                      | ncr_city                 | no   |                          |                                                                                                                                   |
| `locality`                  | text                     | no   |                          |                                                                                                                                   |
| `property_type`             | property_type            | no   |                          |                                                                                                                                   |
| `bhk`                       | text                     | yes  |                          |                                                                                                                                   |
| `approximate_area`          | text                     | yes  |                          |                                                                                                                                   |
| `is_new_property`           | boolean                  | no   | false                    |                                                                                                                                   |
| `scope`                     | renovation_scope[]       | no   | '{}'::renovation_scope[] |                                                                                                                                   |
| `scope_other`               | text                     | yes  |                          |                                                                                                                                   |
| `budget_range`              | budget_range             | yes  |                          |                                                                                                                                   |
| `timeline_preference`       | timeline_preference      | yes  |                          |                                                                                                                                   |
| `full_name`                 | text                     | no   |                          |                                                                                                                                   |
| `mobile`                    | text                     | no   |                          |                                                                                                                                   |
| `email`                     | text                     | yes  |                          |                                                                                                                                   |
| `preferred_contact_time`    | text                     | yes  |                          |                                                                                                                                   |
| `notes`                     | text                     | yes  |                          |                                                                                                                                   |
| `inspiration_theme`         | text                     | yes  |                          |                                                                                                                                   |
| `attachment_urls`           | text[]                   | no   | '{}'::text[]             |                                                                                                                                   |
| `status`                    | lead_status              | no   | 'new'::lead_status       |                                                                                                                                   |
| `assigned_to`               | uuid                     | yes  |                          | FK → auth.users(id)                                                                                                               |
| `admin_notes`               | text                     | yes  |                          |                                                                                                                                   |
| `user_id`                   | uuid                     | yes  |                          | FK → auth.users(id)                                                                                                               |
| `created_at`                | timestamp with time zone | no   | now()                    |                                                                                                                                   |
| `updated_at`                | timestamp with time zone | no   | now()                    |                                                                                                                                   |
| `contacted_at`              | timestamp with time zone | yes  |                          |                                                                                                                                   |
| `won_at`                    | timestamp with time zone | yes  |                          |                                                                                                                                   |
| `lost_at`                   | timestamp with time zone | yes  |                          |                                                                                                                                   |
| `lost_reason`               | text                     | yes  |                          |                                                                                                                                   |
| `carpet_area_sqft`          | numeric(10,2)            | yes  |                          | check (((carpet_area_sqft IS NULL) OR ((carpet_area_sqft > (0)::numeric) AND (carpet_area_sqft <= (100000)::numeric))))           |
| `size_input_mode`           | text                     | yes  |                          | check (((size_input_mode IS NULL) OR (size_input_mode = ANY (ARRAY['bhk_preset'::text, 'total_area'::text, 'room_wise'::text])))) |
| `rooms_detail`              | jsonb                    | no   | '[]'::jsonb              | check ((jsonb_typeof(rooms_detail) = 'array'::text))                                                                              |
| `estimate_low`              | numeric(12,2)            | yes  |                          | check (((estimate_low IS NULL) OR (estimate_low >= (0)::numeric)))                                                                |
| `estimate_high`             | numeric(12,2)            | yes  |                          | check (((estimate_high IS NULL) OR (estimate_high >= (0)::numeric)))                                                              |
| `retain_until`              | date                     | yes  |                          |                                                                                                                                   |
| `estimate_quality`          | text                     | yes  |                          | check ((estimate_quality = ANY (ARRAY['Essential'::text, 'Standard'::text, 'Premium'::text, 'Luxury'::text])))                    |
| `referred_by_agent_id`      | uuid                     | yes  |                          | FK → auth.users(id) ON DELETE SET NULL (040)                                                                                      |
| `client_contact_consent`    | boolean                  | no   | false                    | required true when `referred_by_agent_id` is set (CHECK `renovation_requests_agent_consent`, 040)                                 |
| `client_contact_consent_at` | timestamp with time zone | yes  |                          | required when `referred_by_agent_id` is set (040)                                                                                 |

Indexes (besides PK/unique constraints): `idx_renovation_requests_assigned` (assigned_to), `idx_renovation_requests_referred_by_agent` (referred_by_agent_id, partial), `idx_renovation_requests_city` (city), `idx_renovation_requests_created` (created_at DESC), `idx_renovation_requests_status` (status), `idx_renovation_requests_user` (user_id)

RLS policies:

| Policy                            | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| --------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| renovation_requests: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| renovation_requests: admin insert | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| renovation_requests: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| renovation_requests: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `reviews`

_Created in `001_initial_schema.sql`._

| Column                   | Type                     | Null | Default           | Keys / notes                                                               |
| ------------------------ | ------------------------ | ---- | ----------------- | -------------------------------------------------------------------------- |
| `id`                     | uuid                     | no   | gen_random_uuid() | PK                                                                         |
| `booking_id`             | uuid                     | yes  |                   | FK → bookings(id)                                                          |
| `homeowner_id`           | uuid                     | no   |                   | FK → auth.users(id)                                                        |
| `contractor_id`          | uuid                     | yes  |                   | FK → auth.users(id)                                                        |
| `rating`                 | smallint                 | no   |                   | check (((rating >= 1) AND (rating <= 5)))                                  |
| `comment`                | text                     | yes  |                   |                                                                            |
| `created_at`             | timestamp with time zone | no   | now()             |                                                                            |
| `maintenance_request_id` | uuid                     | yes  |                   | FK → maintenance_requests(id) ON DELETE CASCADE                            |
| `subject_type`           | text                     | no   | 'project'::text   | check ((subject_type = ANY (ARRAY['project'::text, 'maintenance'::text]))) |
| `published`              | boolean                  | no   | false             |                                                                            |

Table constraints: `reviews_subject_check` CHECK ((((subject_type = 'project'::text) AND (booking_id IS NOT NULL) AND (maintenance_request_id IS NULL)) OR ((subject_type = 'maintenance'::text) AND (maintenance_request_id IS NOT NULL) AND (book

Indexes (besides PK/unique constraints): `idx_reviews_contractor` (contractor_id), `idx_reviews_homeowner` (homeowner_id), `idx_reviews_maintenance_request` (maintenance_request_id), `uq_reviews_booking_homeowner` (booking_id, homeowner_id) unique, `uq_reviews_maintenance_homeowner` (maintenance_request_id, homeowner_id) unique

RLS policies:

| Policy                | Command | Roles  | USING                                                                                                     | WITH CHECK                                 |
| --------------------- | ------- | ------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| reviews: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                |                                            |
| reviews: admin insert | INSERT  | public |                                                                                                           | `( SELECT private.is_admin() AS is_admin)` |
| reviews: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                | `( SELECT private.is_admin() AS is_admin)` |
| reviews: select       | SELECT  | public | `(published OR (homeowner_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `services`

_Created in `001_initial_schema.sql`._

| Column               | Type                     | Null | Default             | Keys / notes |
| -------------------- | ------------------------ | ---- | ------------------- | ------------ |
| `id`                 | uuid                     | no   | gen_random_uuid()   | PK           |
| `category`           | service_category         | no   |                     |              |
| `name`               | text                     | no   |                     |              |
| `description`        | text                     | no   |                     |              |
| `base_price`         | numeric(12,2)            | no   | 0                   |              |
| `price_unit`         | price_unit               | no   | 'fixed'::price_unit |              |
| `min_duration_hours` | numeric(5,2)             | no   | 1                   |              |
| `max_duration_hours` | numeric(5,2)             | no   | 8                   |              |
| `image_url`          | text                     | yes  |                     |              |
| `is_active`          | boolean                  | no   | true                |              |
| `sort_order`         | integer                  | no   | 0                   |              |
| `created_at`         | timestamp with time zone | no   | now()               |              |

Table constraints: `services_category_name_key` UNIQUE (category, name)

Indexes (besides PK/unique constraints): `idx_services_active` (is_active), `idx_services_category` (category)

RLS policies:

| Policy                 | Command | Roles  | USING                                                     | WITH CHECK                                 |
| ---------------------- | ------- | ------ | --------------------------------------------------------- | ------------------------------------------ |
| services: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                |                                            |
| services: admin insert | INSERT  | public |                                                           | `( SELECT private.is_admin() AS is_admin)` |
| services: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                | `( SELECT private.is_admin() AS is_admin)` |
| services: select       | SELECT  | public | `(is_active OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `site_visits`

_Created in `002_renovation_requests.sql`._

| Column                | Type                     | Null | Default                        | Keys / notes                                                                                                                  |
| --------------------- | ------------------------ | ---- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | uuid                     | no   | gen_random_uuid()              | PK                                                                                                                            |
| `request_id`          | uuid                     | no   |                                | FK → renovation_requests(id)                                                                                                  |
| `scheduled_date`      | date                     | yes  |                                |                                                                                                                               |
| `scheduled_time`      | time without time zone   | yes  |                                |                                                                                                                               |
| `address`             | text                     | yes  |                                |                                                                                                                               |
| `assigned_to`         | uuid                     | yes  |                                | FK → auth.users(id)                                                                                                           |
| `status`              | site_visit_status        | no   | 'requested'::site_visit_status |                                                                                                                               |
| `measurements`        | jsonb                    | yes  |                                |                                                                                                                               |
| `site_notes`          | text                     | yes  |                                |                                                                                                                               |
| `scope_confirmed`     | text                     | yes  |                                |                                                                                                                               |
| `estimated_duration`  | text                     | yes  |                                |                                                                                                                               |
| `photo_urls`          | text[]                   | no   | '{}'::text[]                   |                                                                                                                               |
| `rescheduled_reason`  | text                     | yes  |                                |                                                                                                                               |
| `cancellation_reason` | text                     | yes  |                                |                                                                                                                               |
| `completed_at`        | timestamp with time zone | yes  |                                |                                                                                                                               |
| `created_at`          | timestamp with time zone | no   | now()                          |                                                                                                                               |
| `updated_at`          | timestamp with time zone | no   | now()                          |                                                                                                                               |
| `measured_area_sqft`  | numeric(10,2)            | yes  |                                | check (((measured_area_sqft IS NULL) OR ((measured_area_sqft > (0)::numeric) AND (measured_area_sqft <= (100000)::numeric)))) |
| `measured_rooms`      | jsonb                    | no   | '[]'::jsonb                    | check ((jsonb_typeof(measured_rooms) = 'array'::text))                                                                        |

Indexes (besides PK/unique constraints): `idx_site_visits_assigned` (assigned_to), `idx_site_visits_date` (scheduled_date), `idx_site_visits_request` (request_id), `idx_site_visits_status` (status)

RLS policies:

| Policy                    | Command | Roles  | USING                                                                                                                                                                                       | WITH CHECK                                 |
| ------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| site_visits: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                  |                                            |
| site_visits: admin insert | INSERT  | public |                                                                                                                                                                                             | `( SELECT private.is_admin() AS is_admin)` |
| site_visits: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                  | `( SELECT private.is_admin() AS is_admin)` |
| site_visits: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (request_id IN ( SELECT renovation_requests.id FROM renovation_requests WHERE (renovation_requests.user_id = ( SELECT auth.uid() AS uid)))))` |                                            |

#### `subscription_usage`

_Created in `011_maintenance_core.sql`._

| Column            | Type                     | Null | Default           | Keys / notes                                                                                                                    |
| ----------------- | ------------------------ | ---- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | uuid                     | no   | gen_random_uuid() | PK                                                                                                                              |
| `subscription_id` | uuid                     | no   |                   | FK → maintenance_subscriptions(id) ON DELETE CASCADE                                                                            |
| `request_id`      | uuid                     | yes  |                   | FK → maintenance_requests(id) ON DELETE CASCADE                                                                                 |
| `usage_type`      | text                     | no   |                   | check ((usage_type = ANY (ARRAY['visit'::text, 'inspection'::text, 'discount'::text, 'credit'::text, 'visit_coverage'::text]))) |
| `category`        | maintenance_category     | yes  |                   |                                                                                                                                 |
| `quantity`        | integer                  | no   | 1                 | check ((quantity >= 0))                                                                                                         |
| `amount`          | numeric(12,2)            | no   | 0                 | check ((amount >= (0)::numeric))                                                                                                |
| `note`            | text                     | yes  |                   |                                                                                                                                 |
| `created_by`      | uuid                     | yes  |                   | FK → auth.users(id)                                                                                                             |
| `created_at`      | timestamp with time zone | no   | now()             |                                                                                                                                 |

Indexes (besides PK/unique constraints): `idx_susage_created_by` (created_by), `idx_susage_request` (request_id), `idx_susage_subscription` (subscription_id, usage_type)

RLS policies:

| Policy                           | Command | Roles  | USING                                                                                                                                                                                                              | WITH CHECK                                 |
| -------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| subscription_usage: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                         |                                            |
| subscription_usage: admin insert | INSERT  | public |                                                                                                                                                                                                                    | `( SELECT private.is_admin() AS is_admin)` |
| subscription_usage: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| subscription_usage: select       | SELECT  | public | `(( SELECT private.is_admin() AS is_admin) OR (subscription_id IN ( SELECT maintenance_subscriptions.id FROM maintenance_subscriptions WHERE (maintenance_subscriptions.user_id = ( SELECT auth.uid() AS uid)))))` |                                            |

#### `support_ticket_messages`

_Created in `022_support_tickets.sql`._

| Column        | Type                     | Null | Default           | Keys / notes                                                             |
| ------------- | ------------------------ | ---- | ----------------- | ------------------------------------------------------------------------ |
| `id`          | uuid                     | no   | gen_random_uuid() | PK                                                                       |
| `ticket_id`   | uuid                     | no   |                   | FK → support_tickets(id) ON DELETE CASCADE                               |
| `sender_role` | text                     | no   |                   | check ((sender_role = ANY (ARRAY['customer'::text, 'homeserve'::text]))) |
| `body`        | text                     | no   |                   |                                                                          |
| `created_at`  | timestamp with time zone | no   | now()             |                                                                          |

Indexes (besides PK/unique constraints): `idx_support_ticket_msgs_tkt` (ticket_id)

RLS policies:

| Policy                                       | Command | Roles  | USING                                                                                                                                                                          | WITH CHECK                                 |
| -------------------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| support_ticket_messages: admin delete        | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                     |                                            |
| support_ticket_messages: admin insert        | INSERT  | public |                                                                                                                                                                                | `( SELECT private.is_admin() AS is_admin)` |
| support_ticket_messages: admin update        | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                     | `( SELECT private.is_admin() AS is_admin)` |
| support_ticket_messages: select own or admin | SELECT  | public | `((ticket_id IN ( SELECT support_tickets.id FROM support_tickets WHERE (support_tickets.user_id = ( SELECT auth.uid() AS uid)))) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `support_tickets`

_Created in `022_support_tickets.sql`._

| Column          | Type                     | Null | Default                            | Keys / notes                                                            |
| --------------- | ------------------------ | ---- | ---------------------------------- | ----------------------------------------------------------------------- |
| `id`            | uuid                     | no   | gen_random_uuid()                  | PK                                                                      |
| `ticket_number` | text                     | no   |                                    | unique                                                                  |
| `user_id`       | uuid                     | yes  |                                    | FK → auth.users(id)                                                     |
| `name`          | text                     | no   |                                    |                                                                         |
| `email`         | text                     | no   |                                    |                                                                         |
| `phone`         | text                     | yes  |                                    |                                                                         |
| `subject`       | text                     | no   |                                    |                                                                         |
| `category`      | support_ticket_category  | no   | 'general'::support_ticket_category |                                                                         |
| `status`        | support_ticket_status    | no   | 'open'::support_ticket_status      |                                                                         |
| `source`        | text                     | no   | 'contact_form'::text               | check ((source = ANY (ARRAY['contact_form'::text, 'dashboard'::text]))) |
| `created_at`    | timestamp with time zone | no   | now()                              |                                                                         |
| `updated_at`    | timestamp with time zone | no   | now()                              |                                                                         |
| `resolved_at`   | timestamp with time zone | yes  |                                    |                                                                         |
| `retain_until`  | date                     | yes  |                                    |                                                                         |

Indexes (besides PK/unique constraints): `idx_support_tickets_status` (status), `idx_support_tickets_user` (user_id)

RLS policies:

| Policy                               | Command | Roles  | USING                                                                                   | WITH CHECK                                 |
| ------------------------------------ | ------- | ------ | --------------------------------------------------------------------------------------- | ------------------------------------------ |
| support_tickets: admin delete        | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                            |
| support_tickets: admin insert        | INSERT  | public |                                                                                         | `( SELECT private.is_admin() AS is_admin)` |
| support_tickets: admin update        | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)` |
| support_tickets: select own or admin | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                            |

#### `theme_saves`

_Created in `020_theme_saves.sql`._

| Column       | Type                     | Null | Default           | Keys / notes |
| ------------ | ------------------------ | ---- | ----------------- | ------------ |
| `id`         | uuid                     | no   | gen_random_uuid() | PK           |
| `theme_slug` | text                     | no   |                   |              |
| `device_id`  | uuid                     | no   |                   |              |
| `created_at` | timestamp with time zone | no   | now()             |              |

Table constraints: `theme_saves_theme_slug_device_id_key` UNIQUE (theme_slug, device_id)

Indexes (besides PK/unique constraints): `idx_theme_saves_slug` (theme_slug)

RLS policies:

_None (RLS on, deny-all: service role only)._

#### `user_profiles`

_Created in `001_initial_schema.sql`._

| Column         | Type                     | Null | Default                | Keys / notes                                  |
| -------------- | ------------------------ | ---- | ---------------------- | --------------------------------------------- |
| `id`           | uuid                     | no   | gen_random_uuid()      | PK                                            |
| `user_id`      | uuid                     | no   |                        | unique; FK → auth.users(id) ON DELETE CASCADE |
| `role`         | user_role                | no   | 'homeowner'::user_role |                                               |
| `full_name`    | text                     | no   |                        |                                               |
| `phone`        | text                     | yes  |                        |                                               |
| `avatar_url`   | text                     | yes  |                        |                                               |
| `city`         | text                     | yes  |                        |                                               |
| `state`        | text                     | yes  |                        |                                               |
| `created_at`   | timestamp with time zone | no   | now()                  |                                               |
| `updated_at`   | timestamp with time zone | no   | now()                  |                                               |
| `email`        | text                     | yes  |                        |                                               |
| `retain_until` | date                     | yes  |                        |                                               |

Indexes (besides PK/unique constraints): `idx_user_profiles_role` (role)

RLS policies:

| Policy                      | Command | Roles  | USING                                                                                                                                                                          | WITH CHECK                                                                                                            |
| --------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| user_profiles: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                     |                                                                                                                       |
| user_profiles: insert own   | INSERT  | public |                                                                                                                                                                                | `((user_id = ( SELECT auth.uid() AS uid)) AND (role = ANY (ARRAY['homeowner'::user_role, 'contractor'::user_role])))` |
| user_profiles: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin) OR ((role = 'contractor'::user_role) AND private.has_booking_with_contractor(user_id)))` |                                                                                                                       |
| user_profiles: update       | UPDATE  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))`                                                                                        | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))`                               |

#### `warranty_requests`

_Created in `002_renovation_requests.sql`._

| Column                 | Type                     | Null | Default                        | Keys / notes        |
| ---------------------- | ------------------------ | ---- | ------------------------------ | ------------------- |
| `id`                   | uuid                     | no   | gen_random_uuid()              | PK                  |
| `booking_id`           | uuid                     | yes  |                                | FK → bookings(id)   |
| `quotation_id`         | uuid                     | yes  |                                | FK → quotations(id) |
| `user_id`              | uuid                     | no   |                                | FK → auth.users(id) |
| `issue_category`       | text                     | no   |                                |                     |
| `description`          | text                     | no   |                                |                     |
| `photo_urls`           | text[]                   | no   | '{}'::text[]                   |                     |
| `preferred_visit_time` | text                     | yes  |                                |                     |
| `status`               | warranty_request_status  | no   | 'new'::warranty_request_status |                     |
| `admin_notes`          | text                     | yes  |                                |                     |
| `resolution_notes`     | text                     | yes  |                                |                     |
| `resolved_at`          | timestamp with time zone | yes  |                                |                     |
| `created_at`           | timestamp with time zone | no   | now()                          |                     |
| `updated_at`           | timestamp with time zone | no   | now()                          |                     |

Indexes (besides PK/unique constraints): `idx_warranty_requests_booking` (booking_id), `idx_warranty_requests_quotation` (quotation_id), `idx_warranty_requests_user` (user_id)

RLS policies:

| Policy                          | Command | Roles  | USING                                                                                   | WITH CHECK                                                                                                                                                                                                                                                                                                     |
| ------------------------------- | ------- | ------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| warranty_requests: admin delete | DELETE  | public | `( SELECT private.is_admin() AS is_admin)`                                              |                                                                                                                                                                                                                                                                                                                |
| warranty_requests: admin update | UPDATE  | public | `( SELECT private.is_admin() AS is_admin)`                                              | `( SELECT private.is_admin() AS is_admin)`                                                                                                                                                                                                                                                                     |
| warranty_requests: insert       | INSERT  | public |                                                                                         | `(( SELECT private.is_admin() AS is_admin) OR ((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'new'::warranty_request_status) AND (admin_notes IS NULL) AND (resolution_notes IS NULL) AND (resolved_at IS NULL) AND ((booking_id IS NULL) OR (booking_id IN ( SELECT bookings.id FROM bookings WHERE ` |
| warranty_requests: select       | SELECT  | public | `((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.is_admin() AS is_admin))` |                                                                                                                                                                                                                                                                                                                |

#### Storage policies (`storage.objects`)

| Policy                          | Command | Roles         | USING                                                                                                                                                                                                      | WITH CHECK                                                                                                  |
| ------------------------------- | ------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| avatars: own delete             | DELETE  | authenticated | `((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))`                                                                                                |                                                                                                             |
| avatars: own update             | UPDATE  | authenticated | `((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))`                                                                                                |                                                                                                             |
| avatars: own write              | INSERT  | authenticated |                                                                                                                                                                                                            | `((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))` |
| lead-attachments: admin manage  | ALL     | authenticated | `((bucket_id = 'lead-attachments'::text) AND ( SELECT private.is_admin() AS is_admin))`                                                                                                                    | `((bucket_id = 'lead-attachments'::text) AND ( SELECT private.is_admin() AS is_admin))`                     |
| maintenance-media: admin manage | ALL     | authenticated | `((bucket_id = 'maintenance-media'::text) AND ( SELECT private.is_admin() AS is_admin))`                                                                                                                   | `((bucket_id = 'maintenance-media'::text) AND ( SELECT private.is_admin() AS is_admin))`                    |
| maintenance-media: read         | SELECT  | authenticated | `((bucket_id = 'maintenance-media'::text) AND (( SELECT private.is_admin() AS is_admin) OR (EXISTS ( SELECT 1 FROM (maintenance_request_media m JOIN maintenance_requests r ON ((r.id = m.request_id))) W` |                                                                                                             |
| project-media: admin manage     | ALL     | authenticated | `((bucket_id = 'project-media'::text) AND ( SELECT private.is_admin() AS is_admin))`                                                                                                                       | `((bucket_id = 'project-media'::text) AND ( SELECT private.is_admin() AS is_admin))`                        |
| project-media: read             | SELECT  | authenticated | `((bucket_id = 'project-media'::text) AND (( SELECT private.is_admin() AS is_admin) OR (EXISTS ( SELECT 1 FROM (project_photos pp JOIN bookings b ON ((b.id = pp.booking_id))) WHERE ((pp.storage_path = ` |                                                                                                             |

---

## Change log

| Date       | Migration file                                                                              | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Why                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-23 | none                                                                                        | First version (draft at repo root): frontend audit, schema of 001–032, proposals                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Owner asked for a database plan                                                                                                                    |
| 2026-11-23 | none                                                                                        | Moved to `docs/DATABASE.md` as the single source of truth; schema detail moved here from `docs/AUDIT.md` §4/§9; added live-vs-migrations audit of production `bswcryjjogsroxdtaqwa` (empty: DIFF-1–DIFF-6); planned changes revised to the owner's decisions (Q4: projects stay static, so no portfolio table or public bucket); push plan added. No database changed                                                                                                                                                                                                                                                                                                                                                                                                                                  | Owner brief, Phase 2                                                                                                                               |
| 2026-11-23 | none                                                                                        | Local stack: `supabase` CLI 2.122.1 as pinned dev dependency, `supabase/config.toml` (Postgres 17, project id `homeserve`, TOTP enrol/verify on, redirect `/auth/callback`). First local start applied 001–025 and failed at 026 (DIFF-6 confirmed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Phase 3 step 1                                                                                                                                     |
| 2026-11-23 | `026_admin_mfa.sql` (edited, never applied to production)                                   | `DROP POLICY IF EXISTS "admin_audit_log: admin select"` before its `CREATE POLICY` (T2.6). Added `supabase/seed.sql` (4 test accounts, lead → visit → accepted quote → project with 30/40/30 milestones and a payment, published + unpublished review, membership, ticket) and pgTAP test `000_rls_baseline`. Verified locally: 001–032 + seed replay on Postgres 17; 32/32 tables with RLS; 115 table + 8 storage policies, 484 columns, all identical to §13; anon writes rejected on every table                                                                                                                                                                                                                                                                                                    | Fresh replay failed at 026 (DIFF-6); local test data and a no-public-write guarantee                                                               |
| 2026-11-23 | `033_lead_estimate_quality.sql`, `034_google_profile_fields.sql`                            | 033: `renovation_requests.estimate_quality` TEXT NULL, CHECK in Essential/Standard/Premium/Luxury. 034: `handle_new_user()` name fallback full_name → name → email → `User`, avatar from `avatar_url` or `picture`; role still forced to homeowner. pgTAP tests 033 (5) and 034 (7). §13.3 is now generated from the local database (`pg_catalog`, `pg_policies`) instead of AUDIT text: 485 columns, 104 indexes, 115 + 8 policies                                                                                                                                                                                                                                                                                                                                                                    | Store the estimator tier as data; Google sign-ups get name and photo                                                                               |
| 2026-11-23 | `035_contractor_profile_visibility.sql`                                                     | Policy `user_profiles: select` re-created: a contractor's row is visible only to the contractor, admins (aal2) and homeowners with a booking assigned to that contractor (new helper `private.has_booking_with_contractor`). pgTAP test 035: contractor, admin aal2 (sees), admin aal1 (doesn't), assigned homeowner (sees), signed-in homeowner with no booking (doesn't), user without profile (doesn't), anon (nothing), and visibility after a booking is assigned. Negative control: the old 005 policy leaks the phone to the unbooked homeowner                                                                                                                                                                                                                                                 | Owner decision Q-DB6: contractor contact details were readable by any signed-in user                                                               |
| 2026-11-23 | `036_reviews_unpublished_by_default.sql`                                                    | `reviews.published` default `true` → `false`; policy unchanged (public sees published only). pgTAP test 036: default, new review hidden from anon and other homeowners, owner and admin (aal2) see it, admin publish makes it public                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Owner decision Q14: admin approval before publishing                                                                                               |
| 2026-11-23 | none (types)                                                                                | Generated `src/types/database.ts` with `npx supabase gen types typescript --local` after 001–036; not yet imported anywhere                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Typed queries for new and reconnected code (owner decision)                                                                                        |
| 2026-11-23 | none                                                                                        | Dropped the planned `lead_attachments` table (owner: not now); removed it from §4, §5, §6.2, §7, §9; open questions Q-DB1–Q-DB6 and Q14 answered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Owner decisions after Phase 2                                                                                                                      |
| 2026-11-23 | 001, 002, 004, 011, 016, 020, 022, 026, 027, 028, 030 (edited, never applied to production) | 33 `uuid_generate_v4()` defaults → `gen_random_uuid()`; 001 creates `pg_trgm` `WITH SCHEMA extensions` and no longer creates `uuid-ossp`. New `scripts/db-replay-search-path.sh`. Verified: replay of 001–036 with `search_path=public` passes (and fails at 001 on the old files, same error as live); `db reset` passes; both give an identical `public`/`private` schema dump and identical storage policies; 35/35 pgTAP on both. §13.3 regenerated (defaults)                                                                                                                                                                                                                                                                                                                                     | First live push failed at 001 (DIFF-7); owner-instructed fix, live has nothing applied                                                             |
| 2026-11-23 | none (production check)                                                                     | After the owner's push of 001–036: read-only check of the live project (`migration list --linked`, one SELECT via `supabase db query --linked`). Schema, RLS, policies, buckets, functions and the auth trigger match the local replay exactly. Found DIFF-8: no table/sequence privileges for the API roles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Push plan step 6                                                                                                                                   |
| 2026-11-23 | `037_explicit_table_grants.sql`                                                             | Explicit grants: service_role all; authenticated S/I/U/D on every table + sequence USAGE, SELECT; anon SELECT on contractor_profiles, maintenance_plans, maintenance_services, reviews, services only (derived from `pg_policies`). No default privileges. New test `037_table_grants` (RLS + exact grants on every table); 035 test: visitors are now denied `user_profiles` outright (42501) instead of seeing 0 rows. `db-replay-search-path.sh` gains `--live-defaults` and `--until`. Verified: live-defaults replay to 036 reproduces "permission denied" for anon, a homeowner and service_role; with 037, 46/46 pgTAP, REST as anon/service_role and a fresh sign-up reading its own profile all work; plain replay and `db reset` 46/46; the grants test fails (4 checks) on a DB without 037 | Live API roles had no privileges (DIFF-8); owner decision on per-role grants                                                                       |
| 2026-11-24 | none (production check)                                                                     | After the owner's push of 037: read-only check. `migration list --linked` shows Remote 001–037; per-role table and sequence privileges identical to local (114 rows, no difference); live REST as a visitor reads `reviews`/`services` (200) and is refused `bookings`/`user_profiles` (401, 42501); the service role reads `bookings`/`reviews` (200). DIFF-8 closed                                                                                                                                                                                                                                                                                                                                                                                                                                  | Push plan step 6                                                                                                                                   |
| 2026-11-24 | none (auth provider, dashboard)                                                             | Google sign-in live: the owner enabled the Google provider with a Web application OAuth client (replacing a Desktop client) and signed in end to end at `http://localhost:3000/login`. Read-only check: 1 Google identity with a `user_profiles` row, role homeowner. DIFF-4 closed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Owner decision; F-auth                                                                                                                             |
| 2026-11-24 | none (app uses 033)                                                                         | T6.7a: the app now writes `renovation_requests.estimate_quality`. `/estimate` ("Save this estimate") and `/get-started` (tier carried in `?quality=` from the estimator) send `estimateQuality`; `renovationRequestSchema` accepts only Essential/Standard/Premium/Luxury (400 otherwise), matching the 033 CHECK; the admin lead page shows the tier. The estimator's lead `notes` no longer contain the tier. No schema change                                                                                                                                                                                                                                                                                                                                                                       | Connect 033 to the pages (T6.7)                                                                                                                    |
| 2026-11-24 | none (app uses 036)                                                                         | T6.7b review moderation: new admin page `/admin/reviews` (waiting / published / all) and `PATCH /api/admin/reviews/:id` `{ published }` (MFA admin, service role, logged to `admin_audit_log` as `review.publish` / `review.unpublish`). `POST /api/reviews` now always writes `published = false`, so an edited review goes back for approval instead of keeping an earlier approval. The customer sees "Awaiting approval" / "Shown on our website". No schema or policy change                                                                                                                                                                                                                                                                                                                      | PRD F-04, Q14                                                                                                                                      |
| 2026-11-24 | `038_accept_quotation_function.sql`                                                         | New function `public.accept_quotation()`: claim quotation → booking → milestones → lead won in one transaction; custom SQLSTATE `HS409` (not open) and `HS422` (no milestones); EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role. `POST /api/quotations/[id]/accept` now makes this one call instead of four writes with manual clean-up. `src/types/database.ts` regenerated. No table or policy change                                                                                                                                                                                                                                                                                                                                                                        | BUILD-PLAN T2.1a: a failure at any step must leave no partial state                                                                                |
| 2026-11-29 | `039_rebrand_seed_text.sql`                                                                 | Data only, no schema change. In the rows seeded by 014 (12 `maintenance_services` by slug, 3 `maintenance_plans` by code) replaces "HomeServe" with "Renozo" in the customer-facing text (name, summary/tagline, description, notes, inclusions/benefits/exclusions), only where it still appears. Locally: 12 services + 1 plan (`complete`) updated; a second run updates 0. 006 seeded no text with the name. Internal `homeserve` values untouched. pgTAP test 039; `db-replay-search-path.sh` passes plain and with `--live-defaults`                                                                                                                                                                                                                                                             | Product renamed to Renozo; seeded text would otherwise still show "HomeServe" on the live site. **Not applied to production; the owner pushes it** |
| 2026-11-29 | none (local config)                                                                         | `supabase/config.toml` `project_id` `homeserve` → `renozo`: local containers are now `supabase_*_renozo` (`scripts/db-replay-search-path.sh` updated). Production unaffected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Rebrand to Renozo (owner-approved)                                                                                                                 |
| 2026-11-30 | `040_agent_referrals.sql`                                                                   | Referral agents for the mobile app: enum value `user_role.agent`; tables `agent_applications`, `agent_commissions` (RLS + explicit grants); `renovation_requests.referred_by_agent_id`, `client_contact_consent`, `client_contact_consent_at` + CHECK; functions `private.is_agent`, `private.check_agent_commission` (trigger), `submit_agent_referral`, `get_agent_referrals`, `review_agent_application`. pgTAP `040_agent_referrals` (37 tests); `db-replay-search-path.sh` passes plain and `--live-defaults` (the script now reads the container name from `config.toml`). Seed: 3 agent test accounts. Types regenerated                                                                                                                                                                        | Mobile app phase 1 (specs/MOBILE-PRD.md). **Not applied to production**                                                                            |
| 2026-12-01 | none (app uses 040)                                                                         | T8.4: admin page `/admin/agents` and API routes use `review_agent_application()` (called with the admin's own client, so the DB re-checks admin + aal2) and write `agent_commissions` with the service role after the MFA-admin check; the agent is always the lead's `referred_by_agent_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Agents can be approved and paid from the website                                                                                                   |
| 2026-12-01 | `041_erasure_agent_data.sql`                                                                | `execute_erasure()` replaced: deletes the agent application, keeps commissions (agent_id → NULL), unlinks referred leads; summary gains 4 keys. Fixes 028: the `theme_saves` delete (no `user_id` column) and `reviews.homeowner_id = NULL` (NOT NULL) made every erasure fail. pgTAP 041 (14 checks); replay passes plain and `--live-defaults`                                                                                                                                                                                                                                                                                                                                                                                                                                                       | T8.6 (Q-M11) and a broken live function. **Not applied to production**. Open: the auth user is still not deletable (NO ACTION keys), T8.7          |
