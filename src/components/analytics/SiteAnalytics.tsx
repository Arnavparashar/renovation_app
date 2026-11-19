'use client'

import { Analytics } from '@vercel/analytics/next'
import { analyticsEnabled, sanitizeAnalyticsUrl } from '@/lib/analytics'

/** Mounted once in the root layout. Renders nothing unless analytics is enabled (see src/lib/analytics.ts). */
export function SiteAnalytics() {
  if (!analyticsEnabled()) return null
  return (
    <Analytics
      beforeSend={(event) => {
        const url = sanitizeAnalyticsUrl(event.url)
        return url ? { ...event, url } : null
      }}
    />
  )
}
