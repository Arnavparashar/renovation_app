import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RATE_LIMIT_EXEMPT, RATE_LIMITED_ROUTES, findRateLimitRule } from './rate-limit-routes'

const API_DIR = join(process.cwd(), 'src', 'app', 'api')

/** Every API route file that exports a POST handler, as its URL path (dynamic segments filled in). */
function postRoutes(): string[] {
  return (readdirSync(API_DIR, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('/route.ts') || f === 'route.ts')
    .filter((f) => /export\s+(async\s+)?function\s+POST\b/.test(readFileSync(join(API_DIR, f), 'utf8')))
    .map((f) => '/api/' + f.replace(/\/?route\.ts$/, '').replace(/\[[^\]]+\]/g, 'x'))
    .map((p) => p.replace(/\/$/, ''))
}

describe('rate-limit route table', () => {
  it('covers every sensitive POST route the audit named', () => {
    for (const p of [
      '/api/renovation-requests', // lead
      '/api/bookings',
      '/api/payments',
      '/api/payments/milestone',
      '/api/maintenance/payments/verify',
      '/api/quotations/x/accept',
      '/api/properties',
      '/api/project-messages',
      '/api/privacy/erasure',
      '/api/maintenance/requests/x/media', // upload
    ]) {
      expect(findRateLimitRule(p), p).toBeDefined()
    }
  })

  it('does not throttle the Razorpay webhook', () => {
    expect(findRateLimitRule('/api/payments/razorpay/webhook')).toBeUndefined()
  })

  it('leaves no POST route neither throttled nor explicitly exempt', () => {
    const routes = postRoutes()
    expect(routes.length).toBeGreaterThan(20)
    const unaccounted = routes.filter(
      (p) => !findRateLimitRule(p) && !RATE_LIMIT_EXEMPT.some((e) => p === e.prefix || p.startsWith(e.prefix + '/')),
    )
    expect(unaccounted).toEqual([])
  })

  it('has sane limits', () => {
    for (const r of RATE_LIMITED_ROUTES) {
      expect(r.limit).toBeGreaterThan(0)
      expect(r.windowMs).toBeGreaterThanOrEqual(60_000)
    }
  })
})
