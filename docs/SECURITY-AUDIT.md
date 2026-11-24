# Security audit: backend

**Date:** 2026-11-19 · **Branch:** `chore/phase3-restructure` (`21ea295`) · **Type:** read-only review. No code, database or config was changed.

**Method** (standard checklist, roughly OWASP Top 10 / ASVS level 1):

- Read every route handler in `src/app/api/`, plus `src/middleware.ts`, `src/lib/api-auth.ts`, `src/lib/maintenance/auth.ts`, `src/lib/razorpay/index.ts`, `src/lib/rate-limit.ts`, `next.config.js` and the auth callback.
- Checked authentication, authorization and ownership (IDOR), input validation, payment integrity, uploads, secrets, error handling, security headers and redirects.
- Scanned all 31 SQL migrations for `SECURITY DEFINER` functions and their grants, RLS helpers and guard triggers.
- Ran `npm audit` on Node 22.

**Severity:** High = realistic path to data exposure or money loss. Medium = logic or integrity flaw, or exploitable only under extra conditions. Low = hardening.

## Out of scope / UNVERIFIED

- **Live database:** whether the live Supabase database matches the migrations is UNVERIFIED (PRD Q6). Agents don't connect to it.
- **Dashboard settings:** Supabase dashboard settings (MFA enforcement, auth URLs, storage limits) are UNVERIFIED. The checklist is in [SUPABASE_AUDIT.md](SUPABASE_AUDIT.md).
- **Vercel:** environment and header behaviour on Vercel are UNVERIFIED.
- **Routes only checked for auth:** the large admin routes (`api/admin/route.ts`, `api/admin/erasure`, `api/admin/maintenance/*`, `api/admin/contractor-applications/[id]`), `api/privacy/erasure`, `api/services*`, `api/support/*` and `api/properties*`. For these I confirmed only that they call an auth guard; I did not review their logic line by line.
- **No penetration testing:** no requests were sent to a running deployment.

## Findings

> **Status (2026-11-19):** S-01 and S-02 are fixed in code by T2.8 (app checks + migration 032). 032 still has to be applied to the live database by the owner (T2.8a). S-04 is fixed by T2.3 and S-06 by T2.7. S-03 is fixed by T2.9 (see the correction under S-03). S-05 and S-07 are fixed by T2.10. Remaining: S-08 (dependency upgrades T1.2c/T1.2d) and S-09 (informational).

| ID   | Severity | Finding                                                                                                           | Task               |
| ---- | -------- | ----------------------------------------------------------------------------------------------------------------- | ------------------ |
| S-01 | High     | Admin MFA is enforced only in app code; the database treats a password-only admin session as full admin           | T2.8               |
| S-02 | Medium   | Several API routes grant admin access by role alone, without the MFA (aal2) check                                 | T2.8               |
| S-03 | Medium   | Quotation and booking status changes don't check the current status (accepted quote can be set to rejected)       | T2.9               |
| S-04 | Medium   | Unvalidated, unbounded request bodies on several routes                                                           | T2.3               |
| S-05 | Low      | Razorpay signatures and the cron secret are compared with `===`, not in constant time                             | T2.10              |
| S-06 | Low      | Rate limiting is per instance and keys on the first `X-Forwarded-For` value                                       | T2.7               |
| S-07 | Low      | `POST /api/payments/milestone` has no error handling around order creation and ignores the upsert result          | T2.10              |
| S-08 | Low      | Vulnerable dependencies: `npm audit --omit=dev` shows 5 (1 critical, 2 high, 2 moderate)                          | T1.2c, T1.2d       |
| S-09 | Info     | CSP allows `'unsafe-inline'` scripts; server-action `allowedOrigins` always includes `localhost:3000`             | —                  |
| S-10 | Medium   | User-entered text (names, contact-form subject and message, applicant details) was placed in email HTML unescaped | fixed (2026-11-19) |

### S-01 (High): admin MFA is not enforced by the database

- **Evidence:** `private.is_admin()` (`005_security_hardening.sql`) is `SELECT COALESCE(private.current_user_role() = 'admin', false)`. It checks the role only, not the session's assurance level (`aal`). Every admin RLS policy uses it.
- **App side:** MFA (aal2) is enforced only in `src/middleware.ts` (pages) and in `requireAdminApi()` / `requireAdmin()` (API).
- **Dashboard side:** `026_admin_mfa.sql` asks for a manual "require MFA" step in the Supabase dashboard. Whether that is done is UNVERIFIED.
- **Impact:** someone with an admin's email and password but no TOTP code can sign in (aal1) and call Supabase's REST API directly with the public anon key. RLS then grants full admin read/write on every table, which bypasses MFA completely. This is exactly the case MFA exists to stop.
- **Fix (proposed):**
  - Add a new migration that makes `private.is_admin()` also require `(auth.jwt() ->> 'aal') = 'aal2'`.
  - The service role is unaffected, because it bypasses RLS.
  - It has to be container-tested like 031, then applied to the live database by the owner after Q6.

### S-02 (Medium): role-only admin checks in API routes

These routes treat `role === 'admin'` as admin without checking aal2. An aal1 admin session can therefore use them:

- `GET/POST /api/project-messages`: any project's messages, read and send
- `GET /api/project-updates`: includes non-public updates
- `GET /api/project-photos`
- `GET /api/bookings/[id]`: any booking with homeowner name, phone and email
- `PATCH /api/quotations/[id]`: admin statuses, via RLS
- `GET /api/renovation-requests`: all leads and their PII, via RLS
- `GET /api/warranty-requests`: via RLS
- `POST /api/payments`: admin override path; a valid Razorpay signature is still required
- `POST /api/maintenance/requests/[id]/media`: admin branch

**Fix:** use `requireAdminApi()` (or check aal2) wherever the admin branch is taken. S-01's fix also closes the routes that go through RLS.

### S-03 (Medium): missing status-transition checks

> **Correction (2026-11-19, T2.9):** for quotations the database already blocked this. The `quotations: update` RLS policy (005) only lets a customer update a row whose current status is `sent` or `viewed`, so "accepted → rejected" by a homeowner failed there (the API returned a generic 500). T2.9 adds the same rule in the API with a clear 409 and removes `accepted` from `PATCH`. The contractor booking issue was real (that route uses the service role) and is fixed by T2.9.

- **`PATCH /api/quotations/[id]`:**
  - A homeowner may send `rejected` or `revision_requested` whatever the current status is. Neither the route nor the DB trigger `guard_quotations()` checks the old status.
  - So a homeowner can set an **accepted** quotation (whose project and milestones already exist) to `rejected`, which leaves the records contradicting each other.
  - The route also lists `accepted` as allowed for customers. The DB trigger blocks it, so that path is dead code, but it should be removed.
- **`PATCH /api/bookings/[id]/status`:** the assigned contractor can set `in_progress` from any status, including `cancelled` or `completed`.

**Fix:**

- Only allow these changes from open statuses (`sent`/`viewed` for quotations; the expected previous statuses for bookings).
- Remove `accepted` from the customer list in the route.
- Optionally add the old-status check to `guard_quotations()` as well.

### S-04 (Medium): input validation

These routes read the body without a Zod schema or length limits:

- `POST /api/project-messages`: `body` has no maximum length, and `attachment_urls` accepts any strings. They aren't rendered as links today, but they are stored as given.
- `POST /api/warranty-requests`
- `POST /api/project-updates` (admin)
- `POST /api/quotations` (admin; totals from the client, T2.2)
- `POST /api/site-visits` (admin)
- `POST /api/payments/milestone`: `milestone_number` isn't type-checked
- `POST /api/payments`

All of these are already covered by T2.3 and T2.2.

### S-05 (Low): non-constant-time secret comparisons

`verifyRazorpaySignature` and `verifyWebhookSignature` (`src/lib/razorpay/index.ts`) and the `CRON_SECRET` check (`api/cron/memberships`) use `===`. **Fix:** `crypto.timingSafeEqual` on equal-length buffers.

### S-06 (Low): rate limiting

The limiter is in memory, so it applies per serverless instance (already T2.7). `clientIp()` takes the first `X-Forwarded-For` entry. Whether Vercel strips a client-supplied value there is UNVERIFIED. When moving to Upstash (T2.7), key on the platform-provided IP.

### S-07 (Low): milestone order creation

If `createRazorpayOrder` throws, the route returns an unhandled 500. The `payments` upsert result is never checked, so the homeowner could get an order that has no matching payment record. The route also doesn't reject bookings that are cancelled. **Fix:** wrap the order call in try/catch, check the upsert error, and reject cancelled bookings.

### S-08 (Low): dependencies

`npm audit --omit=dev`:

| Package                                                     | Severity | Planned fix                                     |
| ----------------------------------------------------------- | -------- | ----------------------------------------------- |
| `next`                                                      | critical | T1.2c (Next 15)                                 |
| `postcss` (Next's copy)                                     | high     | T1.2c                                           |
| `zod`                                                       | high     | T1.2d (zod 4)                                   |
| `@tailwindcss/typography` and its `postcss-selector-parser` | moderate | not yet planned (only fix offered is `--force`) |

`npm audit` including dev dependencies reports 9 (1 critical, 5 high, 3 moderate), the same as the known baseline. T1.2b already removed the main attack path for the Next critical (no remote image hosts).

### S-10 (Medium): unescaped user input in emails (found 2026-11-19 while building T4.1)

- **Evidence:** `src/lib/support/notify.ts` and `src/lib/contractor-applications/notify.ts` interpolated `ticket.name`, `ticket.subject`, the message, `app.full_name`, `app.message` and similar straight into HTML. The templated notifications (`src/lib/notifications/index.ts`, `maintenance-templates.ts`) did the same with `data.name` and other values.
- **Impact:** anyone using the public contact form or the contractor application form could inject links or markup into email sent to HomeServe admins. That is a credible phishing path, because the email arrives from HomeServe's own sender.
- **Fix:** `src/lib/notifications/escape.ts` (`escapeHtml`, `escapeAll`). Templated emails build their HTML from escaped data and keep the plain-text subject and recipient raw. The hand-built admin and applicant emails escape every user-supplied value. Tests in `src/lib/notifications/escape.test.ts`.

### S-09 (Info)

- **CSP:** `script-src` includes `'unsafe-inline'` (documented in `next.config.js`). Move to a nonce-based policy after launch.
- **Server actions:** `allowedOrigins` always lists `localhost:3000`, even in production. This is low risk, but it can be limited to development.

## Checks that passed

- **Authentication:** every API route except the intentionally public ones (lead form, contractor application form, theme saves, sign-out, Razorpay webhook, cron) authenticates server-side with `auth.getUser()`.
- **Ownership (IDOR):** homeowner routes scope by `homeowner_id` / `user_id` before using the service-role client. That covers bookings, messages, photos, updates, milestone payments, payment confirmation, reviews, warranty and maintenance pay/media.
- **Payment integrity:**
  - Amounts are computed on the server: catalogue price × area, stored milestone amounts, and `amount_due`.
  - Checkout and webhook signatures are verified, the webhook against the raw body.
  - Settlement runs in idempotent SQL functions.
- **Database functions:** all 19 `SECURITY DEFINER` functions in the migrations revoke `EXECUTE` from `PUBLIC`/`anon` (and client roles). Payment, refund, erasure, retention and theme functions are granted to `service_role` only. The guard triggers protect sensitive columns.
- **Uploads:**
  - Type allowlist (JPG/PNG/WebP) with a magic-byte check.
  - Size limits (5 MB customer, 15 MB admin) and count limits.
  - Random file names, private buckets, and signed URLs valid for 1 hour.
- **Secrets:**
  - No non-public env vars are used in `'use client'` code.
  - The service-role client is guarded with `server-only` (T1.3).
  - `.env*` files are git-ignored.
  - No secrets in git history, only `.env.example` files (checked 2026-11-17).
- **Errors:** routes log only an error code and hint and return generic messages. No database errors or PII reach responses.
- **Redirects:** the auth callback uses `safeNext()`, which has tests, against open redirects.
- **XSS:** `dangerouslySetInnerHTML` appears only in `JsonLd`, whose data is built from server constants and static content, never user input.
- **Headers:** HSTS (2 years, preload), `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP and a CSP. Production source maps are off.
- **Public forms:** Zod-validated, rate limited, and the contractor form has a honeypot. The contractor form never creates accounts or roles.
- **Cron:** protected by a Bearer `CRON_SECRET`, and fails closed if the secret is unset.
