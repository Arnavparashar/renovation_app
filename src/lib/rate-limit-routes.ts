/**
 * Which POST endpoints the middleware throttles (see lib/rate-limit.ts for the mechanism and its limits).
 * Only POST is counted; PATCH/PUT/DELETE are owner-scoped edits and are not throttled.
 */

export interface RateLimitRule {
  prefix: string
  exact?: boolean
  limit: number
  windowMs: number
}

// POST endpoints that create records and are worth throttling per IP — public lead/contact
// forms get the tightest limits since they need no auth at all; authenticated creation
// endpoints (bookings, payments, service requests) get more room since a real user may
// legitimately retry a few times. See lib/rate-limit.ts for what this can and can't protect.
export const RATE_LIMITED_ROUTES: RateLimitRule[] = [
  { prefix: '/api/renovation-requests', limit: 5, windowMs: 10 * 60_000 },
  { prefix: '/api/support/tickets', limit: 8, windowMs: 10 * 60_000 },
  { prefix: '/api/contractor-applications', exact: true, limit: 5, windowMs: 10 * 60_000 },
  { prefix: '/api/site-visits', limit: 10, windowMs: 10 * 60_000 },
  { prefix: '/api/bookings', limit: 15, windowMs: 10 * 60_000 },
  // Deliberately NOT '/api/payments' as a prefix — that would also throttle
  // /api/payments/razorpay/webhook, which Razorpay's own servers call (not a human abuser).
  // Dropping legitimate webhook deliveries under load would leave payments unsettled.
  { prefix: '/api/payments', exact: true, limit: 15, windowMs: 10 * 60_000 },
  { prefix: '/api/payments/milestone', limit: 15, windowMs: 10 * 60_000 },
  { prefix: '/api/maintenance/requests', limit: 10, windowMs: 10 * 60_000 },
  { prefix: '/api/maintenance/memberships', limit: 10, windowMs: 10 * 60_000 },
  { prefix: '/api/warranty-requests', limit: 10, windowMs: 10 * 60_000 },
  { prefix: '/api/reviews', limit: 10, windowMs: 10 * 60_000 },
  // Anonymous by design (no login — see the route's own comment), so nothing here stops a
  // script from spamming fresh device ids to inflate a theme's save count. Low stakes (a
  // vanity counter, not real data), but cheap to throttle while we're here.
  { prefix: '/api/themes', limit: 20, windowMs: 10 * 60_000 },
  // Authenticated, but each of these writes data, moves money or is destructive, so a
  // stolen or scripted session shouldn't be able to hammer them (pre-launch audit row 22).
  { prefix: '/api/quotations', limit: 10, windowMs: 10 * 60_000 }, // create (admin) + accept (customer)
  { prefix: '/api/properties', limit: 20, windowMs: 10 * 60_000 },
  { prefix: '/api/project-messages', limit: 30, windowMs: 10 * 60_000 },
  { prefix: '/api/privacy/erasure', limit: 5, windowMs: 10 * 60_000 },
  { prefix: '/api/maintenance/payments/verify', limit: 15, windowMs: 10 * 60_000 },
]

/**
 * POST routes that are deliberately NOT throttled here, and why. A test fails when a new POST route
 * is in neither this list nor RATE_LIMITED_ROUTES, so a new endpoint can't ship unconsidered.
 */
export const RATE_LIMIT_EXEMPT: { prefix: string; reason: string }[] = [
  { prefix: '/api/admin', reason: 'admin role + MFA (aal2) required; not reachable by anonymous callers' },
  { prefix: '/api/services', reason: 'POST creates a service: admin-only (requireAdminApi)' },
  { prefix: '/api/project-updates', reason: 'admin-only (requireAdminApi)' },
  {
    prefix: '/api/payments/razorpay/webhook',
    reason: "called by Razorpay's servers; HMAC-verified; dropping deliveries leaves payments unsettled",
  },
  { prefix: '/api/notifications', reason: "marks the caller's own notifications read; no side effects beyond that" },
  { prefix: '/api/auth/signout', reason: "clears the caller's own session" },
]

/** The throttling rule for a POST to `pathname`, if any. */
export function findRateLimitRule(pathname: string): RateLimitRule | undefined {
  return RATE_LIMITED_ROUTES.find((r) =>
    r.exact ? pathname === r.prefix : pathname === r.prefix || pathname.startsWith(r.prefix + '/'),
  )
}
