import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end smoke tests (T3.2). Run with `npm run test:e2e`.
 *
 * The app is built and served with PLACEHOLDER service settings that override anything in
 * `.env.local` (real environment variables take precedence over .env files in Next.js), so the
 * tests can never reach a real Supabase project, Razorpay, Resend or Twilio. Supabase points at a
 * closed local port. The smoke tests only cover pages and flows that need no backend data.
 */
const PORT = 3100
const BASE_URL = `http://127.0.0.1:${PORT}`

const SAFE_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54399',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'e2e-placeholder-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'e2e-placeholder-service-role-key',
  NEXT_PUBLIC_RAZORPAY_KEY_ID: 'rzp_test_e2e_placeholder',
  RAZORPAY_KEY_ID: 'rzp_test_e2e_placeholder',
  RAZORPAY_KEY_SECRET: 'e2e-placeholder',
  RAZORPAY_WEBHOOK_SECRET: 'e2e-placeholder',
  RESEND_API_KEY: 'e2e-placeholder',
  RESEND_FROM_EMAIL: 'e2e@example.invalid',
  TWILIO_ACCOUNT_SID: 'e2e-placeholder',
  TWILIO_AUTH_TOKEN: 'e2e-placeholder',
  TWILIO_PHONE_NUMBER: '+10000000000',
  TWILIO_WHATSAPP_NUMBER: 'whatsapp:+10000000000',
  NEXT_PUBLIC_APP_URL: BASE_URL,
  CRON_SECRET: 'e2e-placeholder',
  UPSTASH_REDIS_REST_URL: '',
  UPSTASH_REDIS_REST_TOKEN: '',
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Build with the placeholder env (NEXT_PUBLIC_* values are inlined at build time), then serve.
    command: `npx next build && npx next start -H 127.0.0.1 -p ${PORT}`,
    url: BASE_URL,
    env: SAFE_ENV,
    reuseExistingServer: false,
    timeout: 600_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
