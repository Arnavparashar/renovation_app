import { track } from '@vercel/analytics'

/**
 * Vercel Web Analytics (T4.4, PRD F-09 / Q3).
 *
 * OFF unless `NEXT_PUBLIC_ANALYTICS_ENABLED=true`: the owner switches it on after confirming the
 * DPDP consent requirement (Q3). When on, only public pages are measured: the signed-in portals and
 * auth pages are excluded, and query strings / fragments are stripped (they can carry tokens or
 * personal details). Events never contain personal data.
 */
export const analyticsEnabled = (): boolean => process.env.NEXT_PUBLIC_ANALYTICS_ENABLED === 'true'

const PRIVATE_PREFIXES = ['/admin', '/homeowner', '/contractor', '/auth', '/login', '/signup', '/forgot-password']

/** The URL to report for a page view, or null to drop it. */
export function sanitizeAnalyticsUrl(rawUrl: string): string | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const path = url.pathname
  if (PRIVATE_PREFIXES.some((p) => path === p || path.startsWith(p + '/'))) return null
  return `${url.origin}${path}`
}

type EventProps = Record<string, string | number | boolean | null>

/** Record a custom event when analytics is enabled; a no-op otherwise. Never pass personal data. */
export function trackEvent(
  name: 'lead_submitted' | 'estimate_viewed',
  props?: EventProps,
  /** Injectable for tests. */
  send: typeof track = track,
): void {
  if (!analyticsEnabled()) return
  try {
    send(name, props)
  } catch {
    /* analytics must never break the page */
  }
}
