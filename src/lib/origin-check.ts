/**
 * Same-origin check for state-changing API requests (pre-launch audit row 33).
 *
 * Route handlers authenticate with a cookie that is SameSite=Lax. This adds a second layer: a browser
 * always sends `Origin` on a cross-origin POST/PUT/PATCH/DELETE, so a request whose Origin is not this
 * site is refused before it reaches a handler.
 *
 * Requests with no `Origin` header are allowed: server-to-server callers (Razorpay's webhook, Vercel
 * cron) and native apps don't send one, and a browser always does for these methods. A request that
 * says `Sec-Fetch-Site: cross-site` without an Origin is still refused.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Server-to-server routes with their own authentication (HMAC signature, bearer secret). */
const EXEMPT_PREFIXES = ['/api/payments/razorpay/webhook', '/api/cron']

function hostOf(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).host.toLowerCase()
  } catch {
    return null
  }
}

export function isCrossOriginMutation(
  method: string,
  pathname: string,
  headers: Pick<Headers, 'get'>,
  appUrl?: string,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false
  if (EXEMPT_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) return false

  const origin = headers.get('origin')
  if (!origin) return headers.get('sec-fetch-site') === 'cross-site'
  if (origin === 'null') return true

  const originHost = hostOf(origin)
  if (!originHost) return true

  const allowed = new Set(
    [headers.get('host'), headers.get('x-forwarded-host'), appUrl].map((v) => hostOf(v)).filter(Boolean) as string[],
  )
  return !allowed.has(originHost)
}
