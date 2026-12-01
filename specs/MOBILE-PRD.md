# PRD: Renozo mobile app (Android + iOS)

**Status:** Draft v0.1, written overnight without the owner (2026-11-30). Every choice the owner has not confirmed is listed in [§11 Open questions / assumptions](#11-open-questions--assumptions).
**Owner:** business owner (Renozo) · **Related:** [PRD.md](PRD.md) (website), [docs/DATABASE.md](../docs/DATABASE.md), mobile repo `../renozo-mobile` (separate git repo, its own `AGENTS.md` and `docs/BUILD-PLAN.md`).

## 1. Summary

One app for Android and iOS, built with Expo (React Native + TypeScript + Expo Router). After sign-in, the screens depend on the user's role. It uses the **same Supabase project and database** as the website. Admins keep using the website; the app has no admin screens.

| Role (DB `user_profiles.role`) | Who                                                                                        | How they get the role                                                        | Phase |
| ------------------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ----- |
| Customer (`homeowner`)         | A flat owner renovating their home                                                         | Self sign-up (as on the website)                                             | 1     |
| Agent (`agent`, **new**)       | A referral partner (broker, RWA member, designer…) who brings flat-owner clients to Renozo | Signs up as a customer, applies in the app, an admin approves on the website | 1     |
| Contractor (`contractor`)      | Renozo's own site contractor (existing role)                                               | Created by an admin (as today)                                               | 2     |
| Admin (`admin`)                | Renozo staff                                                                               | Website only; the app shows "use the website" and signs out                  | –     |

**Agent earnings (decided):** a fixed amount per client, ₹5,000–10,000, set by an admin per deal. The database stores `commission_type` (only `'fixed'` for now) so a percentage can be added later. Payout timing is **TBD** (Q-M3).

## 2. Goals and non-goals

**Goals (phase 1):** customers can request a renovation and follow its status from their phone; agents can apply, submit consented clients, and see their clients' progress and their earnings.

**Non-goals (phase 1):** payments in the app, quote acceptance in the app, chat, push notifications, maintenance bookings, contractor screens, admin screens, offline mode. Each is a later phase or stays on the website (§6).

## 3. Onboarding per role

### 3.1 Customer

1. Open app → **Welcome** (Sign in / Create account).
2. **Create account:** name, email, password (and phone, optional). Google sign-in works (Supabase browser flow with PKCE, added 2026-12-01); the Apple button is a disabled placeholder until Sign in with Apple ships (§8, Q-M5).
3. The DB trigger `handle_new_user()` creates a `homeowner` profile. No role can be chosen at sign-up (guard trigger, migration 018).
4. Land on **Customer home**.

### 3.2 Agent

1. Create an account as in 3.1 (everyone starts as a customer).
2. On **Customer home** (or the profile tab): **"Become a Renozo agent"** → **Agent application** form: full name, mobile (10-digit Indian), city, occupation, a short message, and acceptance of the agent terms (terms text: Q-M2).
3. Submitting inserts a row in `agent_applications` (RLS: own row, status `pending` only).
4. While `pending`, the app routes the user to **"Application under review"** (they can still use customer screens from there).
5. An admin approves on the website (`review_agent_application()`, MFA admin). The role becomes `agent`.
6. On the next app start or pull-to-refresh, the app routes to **Agent home**.
7. If `rejected`: show the reason (if any) and "contact us"; the user stays a customer. Re-applying is not possible in phase 1 (unique row per user; Q-M4).

### 3.3 Contractor (phase 2)

Accounts are created by an admin (`scripts/set-role.mjs` or the future admin UI). Phase 1 shows a **placeholder** screen ("Contractor tools are coming to the app; use the website for now").

### 3.4 Admin

The app detects `role = 'admin'`, shows "Admins use the website" with a link, and signs out. (Admin data needs an MFA `aal2` session; the app does not implement TOTP.)

## 4. Scope and acceptance criteria

### 4.1 Phase 1: customer + agent

| ID    | Feature                       | Acceptance criteria                                                                                                                                                                                                                                    |
| ----- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1.1  | Email sign-up / sign-in / out | A new user can sign up, sign in and sign out; the session survives an app restart (stored in the device keychain / keystore via `expo-secure-store`); wrong password shows a clear error                                                               |
| M1.2  | Role routing                  | After sign-in, `homeowner` → customer tabs; `homeowner` with a `pending` application → "under review"; `agent` → agent tabs; `contractor` → placeholder; `admin` → "use the website" + sign-out. Unknown role → safe error screen + sign-out           |
| M1.3  | Request a renovation          | Customer submits city, locality, property type, scope, budget, timeline, contact details. Goes through the website's `POST /api/renovation-requests` (rate limit, admin email, validation stay in one place). The new request shows in "My requests"   |
| M1.4  | My requests                   | Customer sees only their own requests (RLS `user_id = auth.uid()`), newest first, with a plain-language status                                                                                                                                         |
| M1.5  | Agent application             | Form validates like the DB (name 1–120, mobile `^[6-9]\d{9}$`); one application per user; pending state shown                                                                                                                                          |
| M1.6  | Add a client (agent)          | Fields: client name, mobile, city, locality, property type, scope, notes, and a **required** checkbox "My client agreed to be contacted by Renozo". Submit is disabled until it is ticked. Calls `submit_agent_referral()`; DB refuses without consent |
| M1.7  | My clients (agent)            | Lists only the agent's own referrals via `get_agent_referrals()`: client name, area, property type, status, date. No other customer's data, no admin notes                                                                                             |
| M1.8  | My earnings (agent)           | Lists the agent's commissions (`agent_commissions`, RLS own): client, amount (₹), status (pending / approved / paid / cancelled); totals per status                                                                                                    |
| M1.9  | Account deletion              | In-app "Delete my account" starts the website's DPDP erasure flow (`POST /api/privacy/erasure`) and explains what happens and how long it takes (store requirement, §8)                                                                                |
| M1.10 | Privacy and terms             | Links to the website's privacy policy and terms from sign-up and settings                                                                                                                                                                              |

**Phase 1 is done when:** M1.1–M1.10 pass on a physical Android phone and an iOS device/simulator against a staging (not production) Supabase project; type-check, lint and tests pass; no new npm audit critical/high; the website's API accepts bearer tokens (§7) for the routes the app uses.

### 4.2 Phase 2: contractor (and customer extras)

| ID   | Feature                       | Acceptance criteria                                                                                        |
| ---- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| M2.1 | Contractor jobs and visits    | Contractor sees assigned bookings and maintenance visits (existing RLS), can update job status via the API |
| M2.2 | Project tracking (customer)   | Customer sees project milestones, updates and photos (RLS reads; photos via signed URLs from the API)      |
| M2.3 | Pay a milestone (customer)    | Razorpay checkout in the app via `POST /api/payments/milestone` + the existing verification                |
| M2.4 | Accept a quotation (customer) | Via `POST /api/quotations/[id]/accept` (service role, `accept_quotation()`)                                |
| M2.5 | Push notifications            | Expo push tokens stored per user; sent from the website's notification code                                |
| M2.6 | Google / Apple sign-in        | Configured for both platforms (Sign in with Apple is mandatory on iOS once Google is offered)              |

## 5. Screens

| Area     | Screen                              | Phase | Data                                                 |
| -------- | ----------------------------------- | ----- | ---------------------------------------------------- |
| Auth     | Welcome                             | 1     | –                                                    |
|          | Sign in                             | 1     | Supabase Auth (email)                                |
|          | Create account                      | 1     | Supabase Auth (email)                                |
|          | Forgot password                     | 1     | Supabase Auth (reset email → website page)           |
| Routing  | Loading / role router               | 1     | `user_profiles` (own), `agent_applications` (own)    |
| Customer | Home (shortcuts, "become an agent") | 1     | –                                                    |
|          | Request a renovation                | 1     | API `POST /api/renovation-requests`                  |
|          | My requests                         | 1     | RLS read `renovation_requests` (own)                 |
|          | Request detail                      | 1     | RLS read (own)                                       |
| Agent    | Apply to become an agent            | 1     | RLS insert `agent_applications` (own)                |
|          | Application under review            | 1     | RLS read `agent_applications` (own)                  |
|          | Agent home (summary)                | 1     | RPC `get_agent_referrals()`, RLS `agent_commissions` |
|          | Add a client                        | 1     | RPC `submit_agent_referral()`                        |
|          | My clients                          | 1     | RPC `get_agent_referrals()`                          |
|          | My earnings                         | 1     | RLS read `agent_commissions` (own)                   |
| Shared   | Profile / settings                  | 1     | RLS read/update `user_profiles` (own)                |
|          | Delete account                      | 1     | API `POST /api/privacy/erasure`                      |
| Other    | Contractor placeholder              | 1     | –                                                    |
|          | Admin: "use the website"            | 1     | –                                                    |
|          | Contractor jobs / visits            | 2     | RLS + API                                            |

## 6. Data access: direct (RLS) vs website API

Rule: the app holds **only** the Supabase URL and the **anon** key (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`). The **service-role key never ships in the app**. Anything that needs the service role, a secret (Razorpay, Resend, Twilio), rate limiting or an email side effect goes through the website's API routes.

| Need                                 | Path                                                        | Why                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Own profile, own requests            | Direct, RLS                                                 | Existing own-row policies                                                                                                           |
| Agent application (create/read own)  | Direct, RLS                                                 | 040 policies: own row, insert only as `pending` while a homeowner                                                                   |
| Agent: add client / list clients     | Direct RPC (`submit_agent_referral`, `get_agent_referrals`) | `SECURITY DEFINER` functions expose minimal fields and enforce consent; agents have no direct table access to `renovation_requests` |
| Agent: commissions                   | Direct, RLS                                                 | Own rows only, read-only                                                                                                            |
| Customer: request a renovation       | API `POST /api/renovation-requests`                         | Uses the service role, rate limit and the admin email (T4.1); RLS lets only admins insert leads                                     |
| Payments (milestones, maintenance)   | API `/api/payments/*`, `/api/maintenance/*/pay`             | Razorpay secret + service role                                                                                                      |
| Quote accept                         | API `POST /api/quotations/[id]/accept`                      | `accept_quotation()` is service-role only (038)                                                                                     |
| Bookings, reviews, warranty, support | API routes (all use the service role today)                 | Service role / notifications                                                                                                        |
| Project photos                       | API `GET /api/project-photos` (signed URLs)                 | Private bucket                                                                                                                      |
| Account deletion                     | API `POST /api/privacy/erasure`                             | DPDP workflow (028), admin-reviewed                                                                                                 |

## 7. Website API change needed: bearer tokens

Today every API route authenticates with the **Supabase session cookie** (`requireAuthApi()` / `requireUser()` → `createClient()` from `@supabase/ssr` reading cookies). A native app has no cookie jar shared with the website, so the routes the app calls must **also accept `Authorization: Bearer <supabase access token>`**:

1. In `src/lib/supabase/server.ts` (or a new `fromRequest(req)` helper): if the request has a bearer header, create the client with `global.headers.Authorization = Bearer <token>` and verify with `supabase.auth.getUser(token)` (server-side check against Supabase Auth, never trust a decoded JWT alone). Otherwise fall back to cookies (website unchanged).
2. `requireAuthApi()` returns the same `{ user, profile, isAdmin }` for both. **Admin branches keep requiring `aal2`** (a bearer token from the app is `aal1`, so admin actions stay website-only).
3. CSRF: bearer requests are not cookie-authenticated, so they are not CSRF-exposed; cookie requests keep today's protections.
4. CORS is not needed for a native app (no browser origin); do not add `Access-Control-Allow-Origin: *`.
5. Rate limits (middleware) also apply to app requests; add a per-user key for authenticated routes later.
6. Tests: a route test per auth mode (cookie, bearer, bad bearer → 401).

**Status (2026-12-01): built (T8.3)** in `src/lib/supabase/request-auth.ts`, used by `requireAuthApi()`/`requireAdminApi()` and the app's routes (renovation request, erasure). A bearer header means bearer only (bad token → 401, no cookie fallback); expired, malformed, anon / service-role keys and other projects' tokens are refused; Supabase Auth verifies every token. Extended to every user-facing API route (T8.3b, 2026-12-01); the Razorpay webhook and the cron route keep their signature / secret checks.

## 8. App store requirements

| Requirement                                               | Plan                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sign in with Apple** (App Store 4.8)                    | Required on iOS as soon as Google sign-in (a third-party login) is offered. Google sign-in was added on 2026-12-01 (owner decision), so **Sign in with Apple must ship before any iOS App Store submission** (mobile BUILD-PLAN C2.6b). Android/Play is not affected. Supabase Apple provider + Services ID + key from the Apple account. |
| **In-app account deletion** (Apple 5.1.1(v), Google Play) | Settings → "Delete my account" starts the DPDP erasure request (M1.9). Google Play also needs a **web** deletion link: `/privacy/rights` on the website.                                                                                                                                                                                  |
| **Privacy policy**                                        | Link in the app and in both store listings: the website's `/privacy`. Must mention the app, agents and referred-client data (Q-M6).                                                                                                                                                                                                       |
| Data safety (Play) / privacy labels (Apple)               | Declare: name, email, phone, city (account); referred clients' name and phone (agents); no tracking, no ads SDKs. No analytics SDK in phase 1.                                                                                                                                                                                            |
| Developer accounts                                        | Apple Developer Program and Google Play Console in the business's name (owner action).                                                                                                                                                                                                                                                    |
| Secure storage                                            | Session in `expo-secure-store` (Keychain / Keystore); no secrets in the bundle besides the anon key.                                                                                                                                                                                                                                      |
| Referred-client consent                                   | The agent must confirm the client agreed to be contacted; stored with a timestamp (DPDP: Renozo contacts a person who did not sign up themselves).                                                                                                                                                                                        |

## 9. Technical notes

- Expo SDK + Expo Router (file-based routes, typed). Supabase JS v2 with `persistSession` in a chunked SecureStore adapter (SecureStore values are size-limited).
- Environments: `.env` (gitignored) with `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_WEB_URL`. Development points at a **local** Supabase stack only; production values come from EAS build secrets later.
- Database: migration `040_agent_referrals.sql` (local only, not pushed); see docs/DATABASE.md §9 and §13.

## 10. Phasing and milestones

1. **Now (done overnight, local):** this PRD; migration 040 + tests; app scaffold with auth, role routing, customer and agent screens against a local stack.
2. **Next:** owner answers §11; website bearer auth (T8.3); website admin screens for agent applications and commissions (T8.4); website handling of the `agent` role (T8.5); push 040 to production after review.
3. **Then:** staging Supabase project, EAS builds, internal testing (TestFlight / Play internal track), store listings.
4. **Phase 2:** contractor screens, payments, quote accept, push, Google/Apple sign-in.

## 11. Open questions / assumptions

Assumptions taken overnight (safest reasonable choice); please confirm or change:

| ID    | Question                                                                                               | Assumption taken                                                                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-M1  | How does someone become an agent: separate sign-up, or apply from a customer account?                  | Everyone signs up as a customer, then applies in the app; admin approves. Keeps 018's "no self-assigned roles" rule intact                                                                                                                   |
| Q-M2  | Agent terms (commission conditions, conduct, KYC/PAN for payouts, TDS)                                 | Not written; the app shows a placeholder "terms" link. **No payouts before terms + KYC exist**                                                                                                                                               |
| Q-M3  | When is a commission earned and paid (lead won? first milestone paid? handover?)                       | Admin creates the commission manually per deal (status `pending` → `approved` → `paid`); timing TBD                                                                                                                                          |
| Q-M4  | Can a rejected applicant re-apply?                                                                     | No (one application row per user); an admin can delete the row to allow it                                                                                                                                                                   |
| Q-M5  | Offer Google sign-in in the app?                                                                       | **Answered 2026-12-01 (owner): yes**, Google sign-in via Supabase's browser flow (PKCE), reusing the existing Google provider. Sign in with Apple is **required before any iOS App Store submission** (not built yet, C2.6b)                 |
| Q-M6  | Privacy policy update for the app and for agent-referred clients                                       | Needed before any store submission; not written                                                                                                                                                                                              |
| Q-M7  | Duplicate clients: two agents refer the same flat owner, or the owner already contacted Renozo         | First referral wins by default; an admin decides disputes (commission is created manually). The app never tells an agent whether a phone number already exists (privacy)                                                                     |
| Q-M8  | Should agents see more lead detail (quote value, project stage)?                                       | No: name, area, property type, lead status, date, commission only                                                                                                                                                                            |
| Q-M9  | Referral limit                                                                                         | 20 per agent per 24 hours (DB function); tune later                                                                                                                                                                                          |
| Q-M10 | Commission amount range ₹5,000–10,000: enforce in the DB?                                              | Not enforced in the DB (only `amount > 0`); the admin screen (T8.4) warns outside the range                                                                                                                                                  |
| Q-M11 | Agent account erasure                                                                                  | Done (T8.6, migration 041): the agent application is deleted, commissions are kept with the agent link removed, referred leads stay with the client (consent kept) and lose the agent link. Note T8.7: the login itself is not yet deletable |
| Q-M12 | What can an agent do on the website?                                                                   | A read-only summary page `/agent` (T8.5): clients, earnings, "use the app", account links. Adding clients stays in the app                                                                                                                   |
| Q-M13 | App name, bundle id, icon                                                                              | "Renozo", `in.renozo.app` (placeholder; depends on the domain, PRD Q12)                                                                                                                                                                      |
| Q-M14 | Contractor phase-2 priorities                                                                          | Jobs + visits + status updates first                                                                                                                                                                                                         |
| Q-M15 | Minimum OS versions                                                                                    | Expo SDK defaults                                                                                                                                                                                                                            |
| Q-M16 | Should an agent keep the customer features (their own renovation requests) after approval?             | No for now: the homeowner portal is closed to agents (they get `/agent`). If wanted, allow `agent` on `/homeowner` in the middleware                                                                                                         |
| Q-M17 | Contractor app: may contractors change visit status, upload progress photos, see the customer's phone? | Built with existing APIs/RLS only (2026-12-01): jobs, stages, visits (read-only), start/complete instant jobs, mark a stage done. The rest needs new website APIs (web T8.8) after the owner decides                                         |
