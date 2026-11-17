# Build Plan

The **first `Todo`** task (top to bottom) is always the next one to do. Statuses: `Todo` · `In progress` · `Done` · `Blocked` (blocked tasks name what unblocks them). Feature IDs (F-xx) and questions (Qx) refer to [specs/PRD.md](../specs/PRD.md). Evidence is in [docs/AUDIT.md](AUDIT.md).

"Green" in the acceptance criteria means `npm run build`, `npm run lint` and `npx tsc --noEmit` all exit 0 on Node 22.

Phase 3 (cleanup & restructure) runs under its own approval on branch `chore/phase3-restructure`, with one local commit per group and no push. Its progress is tracked in [Phase 3](#phase-3-cleanup--restructure) below; tasks it completes are also marked Done in their milestone.

## M0: Documentation & baseline

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T0.1 | Phase 2 docs | `AGENTS.md`, `CLAUDE.md`, `README.md`, `specs/PRD.md`, `docs/AUDIT.md`, `docs/BUILD-PLAN.md` | Docs exist and the owner approves them | Done |
| T0.2 | Pin Node 22 | `.nvmrc`, `package.json` (`engines`) | `.nvmrc` = 22; `engines.node` = `22.x` | Done |

## M1: Stabilise (owner-ordered)

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T1.1 | Fix the build failure in OG image and icon routes (`TypeError: Invalid URL` in `@vercel/og`) | `src/app/opengraph-image.tsx`, `src/app/icon.tsx`, `src/app/apple-icon.tsx` | `npm run build` exits 0 on Node 22; `/opengraph-image`, `/icon` and `/apple-icon` return images in `next start`; the root cause is written in the AGENTS.md Decision log | Done (2026-11-17: build exit 0 on Node 22.23.5, tsc 0 errors, lint 0 errors / 3 known warnings) |
| T1.1a | Bring `package-lock.json` back in sync so `npm ci` works | `package-lock.json` | `npm ci` exits 0 on Node 22; only lockfile changes; green | Done (2026-11-17: no version changes; clean `npm ci`, build, tsc, lint pass on Node 22.23.5) |
| T1.2 | Analyse `npm audit` and fix all critical/high findings | `package.json`, `package-lock.json` | Report of each critical/high (package, path, fix) in the Decision log; `npm audit --audit-level=high` exits 0, or every remaining finding has an owner-accepted reason; green | Todo |
| T1.3 | Add `import 'server-only'` to the service-role client | `src/lib/supabase/admin.ts`, `package.json` (add `server-only`) | Importing `admin.ts` from a `'use client'` file fails the build; green; new dependency logged in Decision log | Todo |
| T1.4 | Move CI into the repo | `../.github/workflows/ci.yml` → `.github/workflows/ci.yml` | Workflow at repo root with no `working-directory: homeserve-ai`; uses `node-version-file: .nvmrc`; runs install, lint, type-check and build; passes on GitHub for a push to `main` | In progress (2026-11-17: workflow in repo, verified locally; first GitHub run pending — branch not pushed) |

## M2: Correctness & security

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T2.1 | Check quote-accept milestone insert errors and align the fallback split | `src/app/api/quotations/[id]/accept/route.ts` | A failed milestone insert returns 500 and is logged (no silent project without milestones); fallback split agreed with owner and documented | Todo |
| T2.2 | Recompute quotation totals on the server | `src/app/api/quotations/route.ts`, `src/app/api/quotations/[id]/route.ts` | Subtotal, GST and total derived from line items, GST rate and discount server-side; client-sent totals ignored; Zod schema added | Todo |
| T2.3 | Zod schemas for the remaining body-reading routes | The 13 routes listed in [AUDIT §5](AUDIT.md#5-security) other than `quotations` (covered by T2.2) | Every listed route parses its body with a Zod schema and returns 400 on invalid input; green | Todo |
| T2.4 | Fix 3 `react-hooks/exhaustive-deps` warnings | `AdminProjectMessages.tsx`, `AdminProjectUpdates.tsx`, `ProjectMessagesSection.tsx` | `npm run lint` reports 0 warnings; behaviour unchanged | Todo |
| T2.5 | Correct stale setup docs | `docs/DEPLOYMENT.md` | Lists migrations 001–030 and `scripts/set-role.mjs` for admin; no step contradicts the code | Todo |
| T2.6 | Make migration 026's duplicate policy safe for fresh replays | `supabase/migrations/026_admin_mfa.sql` or a new migration | Fresh replay of 001–030 succeeds on a **local** Supabase; no change to the live DB (agents never touch it) | Blocked (Q6: owner runs the read-only check) |
| T2.7 | Distributed rate limiting with Upstash Redis + `@upstash/ratelimit` (free tier, Q7) | `src/lib/rate-limit.ts`, `src/middleware.ts`, `package.json`, `.env.example` | Same limits as today, enforced across instances; falls back to the in-memory limiter if Upstash env vars are missing or the store errors; owner creates the Upstash database and sets its env vars in Vercel; new dependency and env names logged in AGENTS.md; green | Todo |

## M3: Tests

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T3.1 | Unit test runner + first tests | `package.json` (`test` script), `src/lib/**/*.test.ts` | `npm test` runs; covers `lib/estimate.ts`, `lib/size.ts`, `lib/validations`, `lib/rate-limit.ts`, `lib/auth/redirect.ts` (`safeNext`) | Todo |
| T3.2 | E2E smoke tests | `tests/e2e/*`, Playwright config | Home, services, contact load; lead form shows validation errors; `/admin` redirects to `/login` when signed out | Todo |
| T3.3 | Tests in CI | `.github/workflows/ci.yml` | CI runs unit + e2e and fails on failure | Todo |

## M4: Production gaps (P0)

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T4.1 | Admin email via Resend on each new lead (F-11, Q10) | `src/app/api/renovation-requests/route.ts`, `src/lib/notifications/*` | Admin receives an email per lead; a failed email doesn't fail the submission; recipient is the single inbox in env `LEADS_NOTIFY_EMAIL` (Q11); missing env var means no email sent, with a warning logged; env name added to `.env.example` and AGENTS.md | Todo |
| T4.2 | Testimonials from published reviews (F-04, confirmed) | New public component + page wiring | Only `published` reviews shown; section hidden when there are none | Todo |
| T4.3 | Real projects gallery (F-03) | `src/app/projects/page.tsx` + data source | Real projects shown; admin can update without code | Blocked (Q4) |
| T4.4 | Vercel Web Analytics (F-09, Q3) | `src/app/layout.tsx`, `package.json` | Page views and lead submissions tracked; owner confirms the DPDP consent requirement before deploy (consent banner added if required); new dependency logged | Todo |
| T4.5 | Single source for services content (F-02, Q2) | n/a | Decision: keep `src/lib/services/data.ts`. Verified 2026-11-17: no public page reads the DB `services` table (only admin pages and `/api/bookings` do) | Done |
| T4.6 | Confirm contact details (F-12) | `src/app/contact/page.tsx`, footer | Details match owner-confirmed values | Blocked (Q1) |
| T4.7 | Remove the legacy "HomeServe AI" name from user-visible text | `src/components/homeowner/HomeownerMilestonePayment.tsx` (Razorpay checkout `name: 'HomeServe'`). `RESEND_FROM_NAME=HomeServe` is done in Phase 3 with `.env.example` | Razorpay checkout shows "HomeServe"; sender domain and site URL **unchanged** until Q12 | Done (2026-11-17, Phase 3 group D) |

## M5: P1 operations

| ID | Task | Files | Acceptance criteria | Status |
|---|---|---|---|---|
| T5.1 | Price and activate maintenance plans | Admin data entry (no code) | Plans active with real prices | Blocked (Q8: plans stay inactive until the owner sets prices) |
| T5.2 | Schedule the retention job | Supabase pg_cron (manual) | `enforce_retention_schedule()` scheduled with confirmed periods | Blocked (Q9: stays unscheduled until periods are confirmed) |

## Phase 3: Cleanup & restructure

Approved proposal (2026-11-17). Gate after every group: `npm ci`, build, type-check and lint pass on Node 22.

| Group | Rows | Scope | Status |
|---|---|---|---|
| A | 1–5 | Delete `__MACOSX/`, `.DS_Store` ×3, empty `../.claude/`, `tsconfig.tsbuildinfo`; move `screenshot_*.png` ×5 to `../../homeserve-planning/screenshots/`. None of these were tracked by git | Done |
| B | 6–9 | Delete theme scripts; move 4 root docs to `docs/` (fix links); delete `Magnetic.tsx`; merge duplicate `MarkRead.tsx` | Done |
| C | 10 | Uninstall 12 unused packages | Done |
| D | 11–13 + naming | CI into repo (T1.4); `.env.example`; `.gitignore`; Razorpay name (T4.7); Prettier config + `eslint-config-prettier`; Husky/lint-staged files (hook **not** activated) | Done |
| E | — | One-time Prettier reformat, own commit, no logic changes | Todo (after owner OK) |
| F | 14 | Rename folder `homeserve-ai/` → `homeserve/` | Owner does it personally after E |
