# HomeServe

Website and operations platform for **HomeServe**, a home-renovation business in Delhi NCR. It covers:

- the public marketing site with a lead form
- an admin portal (leads → site visits → quotations → projects and milestone payments)
- a homeowner portal (quotes, Razorpay payments, progress, warranty)
- a contractor portal
- home-maintenance services and memberships

Built with Next.js 14, TypeScript, Tailwind CSS and Supabase.

| Doc                                                                                                      | Purpose                                                                                 |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [AGENTS.md](AGENTS.md)                                                                                   | Source of truth: stack, structure, schema summary, conventions, known issues, decisions |
| [specs/PRD.md](specs/PRD.md)                                                                             | Product requirements and priorities                                                     |
| [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md)                                                                 | Ordered task list                                                                       |
| [docs/AUDIT.md](docs/AUDIT.md)                                                                           | Repository audit + column-level schema                                                  |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)                                                                 | Supabase, Razorpay, Resend, Twilio and Vercel setup (partly stale: BUILD-PLAN T2.5)     |
| [docs/INCIDENT_RESPONSE.md](docs/INCIDENT_RESPONSE.md)                                                   | Data-breach runbook                                                                     |
| [docs/DPA_INVESTIGATION.md](docs/DPA_INVESTIGATION.md), [docs/SUPABASE_AUDIT.md](docs/SUPABASE_AUDIT.md) | Vendor DPA status; Supabase dashboard settings to verify                                |

## Setup

**Prerequisites:**

- Node **22.x** (`nvm use` reads `.nvmrc`)
- npm
- a Supabase project
- Razorpay test keys (for payments)

1. Install dependencies:

   ```bash
   npm install
   cp .env.example .env.local   # then fill in the values (names below)
   ```

2. Apply every migration in `supabase/migrations/` **in numeric order (001 → 030)**, then `supabase/seeds/001_services.sql`.
   - Known issue: 026 re-creates a policy from 016 (BUILD-PLAN T2.6).
3. In the Supabase dashboard, enable Email auth (and Google if used), and set the Auth redirect URL to `<APP_URL>/auth/callback`.
4. Create an admin account. Public signup only ever creates homeowners.

   ```bash
   node scripts/set-role.mjs you@example.com admin "Full Name" "InitialPassword"
   ```

   On first visit to `/admin`, the admin must enrol TOTP MFA.

5. Start the dev server:

   ```bash
   npm run dev   # http://localhost:3000
   ```

## Environment variables

Names only; never commit values. Details: [AGENTS.md › Env variables](AGENTS.md#env-variables-names-only).

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_RAZORPAY_KEY_ID
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
RESEND_API_KEY
RESEND_FROM_EMAIL
RESEND_FROM_NAME
TWILIO_ACCOUNT_SID
TWILIO_AUTH_TOKEN
TWILIO_PHONE_NUMBER
TWILIO_WHATSAPP_NUMBER
NEXT_PUBLIC_APP_URL
CRON_SECRET
```

## Commands

| Command                                                                     | Purpose                             |
| --------------------------------------------------------------------------- | ----------------------------------- |
| `npm run dev`                                                               | Dev server                          |
| `npm run build` / `npm start`                                               | Production build / serve            |
| `npm run lint`                                                              | ESLint                              |
| `npx tsc --noEmit`                                                          | Type-check                          |
| `node scripts/set-role.mjs <email> <admin\|contractor> ["Name" "Password"]` | Create or promote internal accounts |

## Folder structure

```
.github/workflows/   CI
src/
  middleware.ts      rate limiting, role gate, admin MFA
  app/               routes: public pages, admin/, homeowner/, contractor/, api/
  components/        UI by domain; primitives in ui/
  lib/               supabase clients, domain logic, validation, SEO
  types/
supabase/
  migrations/        001–030, applied in order
  seeds/
scripts/             set-role.mjs
docs/                AUDIT, BUILD-PLAN, DEPLOYMENT, INCIDENT_RESPONSE, DPA_INVESTIGATION, SUPABASE_AUDIT
specs/               PRD.md
```

## Licence

Private, all rights reserved.
