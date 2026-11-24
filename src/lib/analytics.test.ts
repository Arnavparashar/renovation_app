import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const va = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@vercel/analytics', () => va)

import { analyticsEnabled, sanitizeAnalyticsUrl, trackEvent } from './analytics'

const env = { ...process.env }
beforeEach(() => va.track.mockReset())
afterEach(() => {
  process.env = { ...env }
})

describe('analytics switch', () => {
  it('is off unless NEXT_PUBLIC_ANALYTICS_ENABLED is exactly "true"', () => {
    delete process.env.NEXT_PUBLIC_ANALYTICS_ENABLED
    expect(analyticsEnabled()).toBe(false)
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = '1'
    expect(analyticsEnabled()).toBe(false)
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = 'true'
    expect(analyticsEnabled()).toBe(true)
  })

  it('trackEvent sends nothing while off, and the event when on', () => {
    delete process.env.NEXT_PUBLIC_ANALYTICS_ENABLED
    trackEvent('lead_submitted', { city: 'Noida' })
    expect(va.track).not.toHaveBeenCalled()
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = 'true'
    trackEvent('lead_submitted', { city: 'Noida', scope_count: 2 })
    expect(va.track).toHaveBeenCalledWith('lead_submitted', { city: 'Noida', scope_count: 2 })
  })

  it('trackEvent never throws', () => {
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = 'true'
    const failing = () => {
      throw new Error('blocked by an ad blocker')
    }
    expect(() => trackEvent('lead_submitted', undefined, failing)).not.toThrow()
  })
})

describe('sanitizeAnalyticsUrl', () => {
  it('strips query strings and fragments from public pages', () => {
    expect(sanitizeAnalyticsUrl('https://homeserve.example/estimate?mode=room_wise&rooms=a#top')).toBe(
      'https://homeserve.example/estimate',
    )
  })

  it.each([
    '/admin/leads/123',
    '/homeowner/dashboard',
    '/contractor/jobs',
    '/auth/reset-password?code=secret',
    '/login?redirect=/admin',
    '/signup',
    '/forgot-password',
  ])('drops private page %s', (path) => {
    expect(sanitizeAnalyticsUrl(`https://homeserve.example${path}`)).toBeNull()
  })

  it('keeps look-alike public paths such as /administration-tips', () => {
    expect(sanitizeAnalyticsUrl('https://homeserve.example/administration-tips')).toBe(
      'https://homeserve.example/administration-tips',
    )
  })

  it('drops anything that is not a URL', () => {
    expect(sanitizeAnalyticsUrl('not a url')).toBeNull()
  })
})
