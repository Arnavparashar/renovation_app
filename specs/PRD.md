# PRD: Renozo

**Status:** Draft v1.1 (owner answers to §9 recorded) · **Date:** 2026-11-17 · **Owner:** business owner (Renozo)

**Product name:** Renozo (renamed from HomeServe on 2026-11-29). It is **not** an AI product. Internal identifiers that still say `homeserve` are listed in [AGENTS.md › Known issues](../AGENTS.md#known-issues--tech-debt).

Sources: the code (audited in [docs/AUDIT.md](../docs/AUDIT.md)) and owner answers. Claims taken from the planning blueprint (kept outside the repo) are marked **UNVERIFIED**; where the blueprint conflicts with the code, the code wins. Items marked **Proposed** are suggestions awaiting owner confirmation.

## 1. Problem & goals

**Problem.** Homeowners in Delhi NCR planning a renovation struggle to find a trustworthy firm, get a transparent price, and follow progress and payments once work starts. For Renozo, the business problem is turning website visitors into qualified leads and running each project (site visit → quote → execution → payment → warranty) from one system instead of spreadsheets and phone calls.

**Goals**

1. Capture renovation leads from the public site and get each one contacted within one business day (the promise made on `/contact`).
2. Give the admin team one pipeline from lead to completed, paid project.
3. Give homeowners self-service visibility: quotation, progress updates, milestone payments, warranty.
4. Rank in search for renovation services across NCR cities.
5. (P1) Grow recurring revenue through home-maintenance services and memberships.

## 2. Users

| User                                                              | Priority | Needs                                                                                                                                            |
| ----------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Homeowner** (prospect or customer)                              | P0       | Understand services and indicative cost, request a consultation, review and accept a quote, pay securely, follow progress, raise warranty issues |
| **Business owner / admin team**                                   | P0       | See and qualify leads, schedule site visits, build GST quotations, run projects and milestone payments, handle support, keep an audit trail      |
| **Site contractor** (Renozo's own; one account, created by admin) | P1       | See assigned jobs and visits, update job status                                                                                                  |

There is no public contractor signup. Applicants use `/careers`, and an admin approves them manually.

## 3. Scope

**In scope:** everything currently in the codebase (owner decision, option A), prioritised in §4.

**Out of scope** (described in the blueprint but absent from the code):

- AI recommendations or chatbot
- native mobile apps
- an open multi-vendor marketplace with vendor self-signup
- wallet, coupons and referrals
- Hindi or regional languages
- cities outside Delhi NCR
- auto-debit or monthly membership billing (`docs/DEPLOYMENT.md` §12: intentionally not enabled)

## 4. Features

Existing features are described as the code implements them. Acceptance criteria are the checks a task must pass.

### P0: Public site

| ID   | Feature             | Acceptance criteria                                                                                                                                                                                                                            |
| ---- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | Home page           | Loads with HTTP 200; sections: hero, estimate, services, themes, process, before/after, why us, maintenance teaser, FAQ, CTA; sticky CTA on mobile                                                                                             |
| F-02 | Services pages      | `/services` lists all services; each `/services/[slug]` renders with metadata and canonical URL. Page content comes only from `src/lib/services/data.ts`; public pages show no fields that exist only in the DB `services` table (Q2, decided) |
| F-03 | Projects gallery    | Shows real Renozo projects (before/after, location, scope). **Q4:** starts as a static data file; admin management later. Today: stock images (Partial)                                                                                        |
| F-04 | Testimonials        | Confirmed (2026-11-17): published `reviews` (rating + comment) are shown on public pages; unpublished ones never appear. **Q14:** a review is published only after admin approval                                                              |
| F-05 | Estimate calculator | `/estimate` returns a low–high range for property type, size and scope; CTA leads to `/get-started`                                                                                                                                            |
| F-06 | Design themes       | `/themes` and `/themes/[slug]` render all themes; anonymous save works and is rate-limited                                                                                                                                                     |
| F-07 | Content & legal     | About, how-it-works, FAQs, blog, locations, privacy, rights, terms and refund policy render with metadata                                                                                                                                      |
| F-08 | SEO                 | Every public page has a title, description and canonical URL; `sitemap.xml`, `robots.txt`, JSON-LD, OG image and icons are generated; **`npm run build` succeeds**                                                                             |
| F-09 | Analytics           | Vercel Web Analytics (Q3, decided) tracks page views and lead-form submissions. **Whether DPDP requires consent is still to be confirmed** before it goes live                                                                                 |

### P0: Leads

| ID   | Feature           | Acceptance criteria                                                                                                                                                                                                                          |
| ---- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-10 | Lead form         | `/get-started` submits without login; server validates with Zod; row created in `renovation_requests` with status `new` and a reference number; more than 5 submissions per IP in 10 min returns 429; privacy consent shown                  |
| F-11 | Lead notification | Confirmed (Q10): admin receives an email through Resend for every new lead; a failed email never fails the submission. Today `POST /api/renovation-requests` sends nothing. Recipient: one fixed inbox set by env `LEADS_NOTIFY_EMAIL` (Q11) |
| F-12 | Contact           | `/contact` shows phone, email and a link to the lead form; contact details are real (Q1)                                                                                                                                                     |

### P0: Admin

| ID   | Feature                                                                               | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-20 | Access                                                                                | Only `admin` role; TOTP enrolment forced, aal2 required on every `/admin/*` route except `/admin/mfa/*`                                                                                                                                                                                                                                                                      |
| F-21 | Lead pipeline                                                                         | List, filter and open leads; move status through `new → contacted → qualified → site_visit_scheduled → site_visit_completed → quote_preparation → quote_sent → negotiation → won/lost`; record lost reason                                                                                                                                                                   |
| F-22 | Site visits                                                                           | Schedule against a lead; record measurements, notes and photos                                                                                                                                                                                                                                                                                                               |
| F-23 | Quotations                                                                            | Build line items with GST and discount plus a payment schedule; lifecycle `draft → sent → viewed → accepted/rejected/revision_requested/expired`. **Proposed:** server recomputes totals                                                                                                                                                                                     |
| F-24 | Projects                                                                              | Accepted quote creates a project booking with milestones from the payment schedule. **Standard split: 30 / 40 / 30** (advance / mid-project / completion & handover); a quotation may set its own schedule, and every screen shows the stored milestone names and percentages; admin posts updates and photos and messages the homeowner; records handover date and warranty |
| F-25 | Payments                                                                              | View all payments; refunds go through Razorpay or are recorded offline                                                                                                                                                                                                                                                                                                       |
| F-26 | Customers, users, team, services, support tickets, contractor applications, audit log | List and detail views; only admin can change data                                                                                                                                                                                                                                                                                                                            |

### P0: Homeowner portal

| ID   | Feature                                   | Acceptance criteria                                                                                                                |
| ---- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| F-30 | Account                                   | Email/password or Google signup always creates a `homeowner`; email verification; password reset                                   |
| F-31 | Requests & quotations                     | See own requests and their status; open a sent quotation and accept or reject it                                                   |
| F-32 | Project tracking                          | See own projects only: milestones, public updates and photos (signed URLs), messages                                               |
| F-33 | Payments                                  | Pay advance and milestones through Razorpay; payment settles only after server signature verification or the webhook; history page |
| F-34 | Warranty, reviews, support, notifications | Raise a warranty request with photos; review a completed project; open and reply to support tickets; read notifications            |
| F-35 | Privacy rights                            | Request data erasure; admin reviews before execution                                                                               |

### P1: Contractor portal

| ID   | Feature                 | Acceptance criteria                                                                                    |
| ---- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| F-40 | Jobs & visits           | Contractor sees only assigned bookings and maintenance visits; can move a job through allowed statuses |
| F-41 | Profile & notifications | Edit own profile; read notifications                                                                   |

### P1: Maintenance & memberships

| ID   | Feature               | Acceptance criteria                                                                                                                                                                                                                       |
| ---- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-50 | Maintenance catalogue | `/maintenance` lists active services with indicative prices, or "quoted after inspection"                                                                                                                                                 |
| F-51 | Requests              | Homeowner books a service for a saved property; admin confirms, schedules, sets charges and assigns a technician; homeowner pays and confirms completion                                                                                  |
| F-52 | Memberships           | Admin prices and activates plans (activation impossible without an annual price); homeowner buys one-time annual membership; daily cron rolls terms and sends renewal/expiry emails. Plans stay inactive until the owner sets prices (Q8) |

### P2

| ID   | Feature                                              | Acceptance criteria |
| ---- | ---------------------------------------------------- | ------------------- |
| F-60 | WhatsApp click-to-chat, Google Business / Maps embed | **Proposed**        |
| F-61 | Blog managed without code changes                    | **Proposed**        |

## 5. Pages & user flows

**Lead → project (P0):**

1. Visitor: `/` or `/services/*` → `/get-started` (lead created)
2. Admin: `/admin/leads/[id]` (qualify) → `/admin/site-visits/new` → `/admin/quotations/new` (send)
3. Homeowner (signs in): `/homeowner/quotations/[id]` (accept) → `/homeowner/projects/advance-payment` (Razorpay)
4. Admin: `/admin/projects/[id]` (updates, milestones)
5. Homeowner: `/homeowner/projects/[id]` (progress, pay milestones) → review → `/homeowner/warranty/new` if needed

**Maintenance (P1):**

- `/maintenance` → `/homeowner/maintenance/new` → admin `/admin/maintenance/[id]` (confirm, schedule, charge) → contractor `/contractor/visits/[id]` → homeowner pays and confirms
- Membership: `/maintenance/plans` → `/homeowner/membership/join`

**Route map:** [docs/AUDIT.md §3](../docs/AUDIT.md#3-features).

## 6. Data model

Core chain: `renovation_requests` → `site_visits` → `quotations` → `bookings` → `milestones` / `payments` / `project_updates` / `project_messages` / `project_photos` → `reviews`, `warranty_requests`.

- Identity: `user_profiles` (role).
- Maintenance: `customer_properties` → `maintenance_requests` / `maintenance_subscriptions` → `maintenance_payments`.

Full schema: [docs/DATABASE.md](../docs/DATABASE.md). Summary: [AGENTS.md](../AGENTS.md#supabase-schema--rls-summary).

## 7. Non-functional requirements

| Area          | Requirement                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Performance   | Public pages p95 load < 2 s (blueprint target, **UNVERIFIED**, confirm). Images via `next/image` with remote patterns as configured                                           |
| SEO           | As F-08; location pages for Delhi, Noida, Greater Noida, Ghaziabad, Gurugram, Faridabad                                                                                       |
| Accessibility | WCAG 2.1 AA (blueprint, **UNVERIFIED**, confirm). Keyboard reachable; labelled form fields; reduced-motion respected (`useReducedMotion` exists)                              |
| Security      | RLS on every table; service-role key server-only; admin MFA; signed Razorpay webhook; rate-limited public POSTs; security headers + CSP (`next.config.js`); no secrets in git |
| Privacy       | India DPDP: consent notice on forms, erasure workflow, retention schedule (029; stays unscheduled until periods are confirmed, Q9)                                            |
| Mobile-first  | All public pages and the lead form usable at 360 px width; touch targets ≥ 44 px (`coarse:min-h-11` pattern in code)                                                          |
| Reliability   | Payment settlement idempotent (unique order IDs, SQL settle functions); cron protected by `CRON_SECRET`                                                                       |

## 8. Success metrics

| Metric                     | Source                           | Target                                                    |
| -------------------------- | -------------------------------- | --------------------------------------------------------- |
| Leads per month            | `renovation_requests.created_at` | Set after a 4–8 week baseline once analytics is live (Q5) |
| Lead first-contact time    | `contacted_at − created_at`      | ≤ 1 business day (from `/contact` copy)                   |
| Lead → won conversion      | `lead_status = won` / all leads  | Set after the same baseline (Q5)                          |
| Quote acceptance rate      | accepted / sent `quotations`     | 60% (blueprint, **UNVERIFIED**)                           |
| Milestone payments on time | `payments` vs milestone due      | Owner to set                                              |
| Build health               | CI on `main`                     | Green                                                     |

## 9. Open questions

| #   | Question                                                                                                                                                                                     | Status (2026-11-17)                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Are the published phone number, email and NCR service areas real and final?                                                                                                                  | **Open**: owner will confirm                                                                                                                                                    |
| Q2  | Services content: keep the static file or move public pages to the DB `services` table?                                                                                                      | **Decided**: keep `src/lib/services/data.ts`; no DB-only fields on public pages                                                                                                 |
| Q3  | Which analytics tool, and is a consent banner required?                                                                                                                                      | **Decided**: Vercel Web Analytics. DPDP consent requirement **still open**                                                                                                      |
| Q4  | Where do real project photos come from, and who manages them? (Testimonials: decided by F-04)                                                                                                | **Decided (2026-11-23)**: the projects gallery starts as a static data file (no database table yet)                                                                             |
| Q5  | Targets for leads per month and conversion?                                                                                                                                                  | **Decided**: measure a 4–8 week baseline after analytics is live, then set targets                                                                                              |
| Q6  | Is the live Supabase database fully migrated to 030, and did 026 apply cleanly?                                                                                                              | **Answered (2026-11-23)**: production `bswcryjjogsroxdtaqwa` is empty, no migration applied (read-only audit, [DATABASE.md §2](../docs/DATABASE.md#2-live-state-vs-migrations)) |
| Q7  | Store for distributed rate limiting?                                                                                                                                                         | **Decided**: Upstash Redis + `@upstash/ratelimit`, free tier                                                                                                                    |
| Q8  | Maintenance plan prices and benefits                                                                                                                                                         | **Decided**: plans stay inactive until priced                                                                                                                                   |
| Q9  | Retention periods for `enforce_retention_schedule()`                                                                                                                                         | **Decided**: job stays unscheduled until periods are confirmed                                                                                                                  |
| Q10 | Email admins for each new lead?                                                                                                                                                              | **Decided**: yes, via Resend                                                                                                                                                    |
| Q11 | Which address(es) receive new-lead emails (one fixed inbox, or every `admin` user)?                                                                                                          | **Decided**: one fixed inbox, set by env `LEADS_NOTIFY_EMAIL`                                                                                                                   |
| Q12 | What is the real production domain for Renozo? (Code and config still mention `homeserveai.com`, `homeserve.ai`, `homeserve.in` with `hello@`/`privacy@`, from before the 2026-11-29 rename) | **Open**: sender domain, site URL and contact addresses stay unchanged until the owner gives the new domain                                                                     |
| Q13 | Standard payment split?                                                                                                                                                                      | **Decided (2026-11-17)**: 30 / 40 / 30. Used as the quotation default, the quote-accept fallback and the default for project bookings without a quotation (BUILD-PLAN T2.1)     |
| Q14 | Do customer reviews go public immediately or after admin approval?                                                                                                                           | **Decided (2026-11-23)**: after admin approval (migration 036; admin action in BUILD-PLAN T6.7)                                                                                 |
