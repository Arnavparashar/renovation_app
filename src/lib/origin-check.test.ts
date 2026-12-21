import { describe, expect, it } from 'vitest'
import { isCrossOriginMutation } from './origin-check'

const h = (o: Record<string, string>) => new Headers(o)
const APP = 'https://renozo.example'

describe('isCrossOriginMutation (audit row 33)', () => {
  it('blocks a cross-origin POST/PUT/PATCH/DELETE', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(
        isCrossOriginMutation(m, '/api/properties', h({ origin: 'https://evil.example', host: 'renozo.example' }), APP),
      ).toBe(true)
    }
  })

  it('allows same-origin requests, by Host header, forwarded host or the configured app URL', () => {
    expect(
      isCrossOriginMutation(
        'POST',
        '/api/properties',
        h({ origin: 'https://renozo.example', host: 'renozo.example' }),
        APP,
      ),
    ).toBe(false)
    expect(
      isCrossOriginMutation(
        'POST',
        '/api/properties',
        h({ origin: 'https://renozo.example', host: 'internal:3000', 'x-forwarded-host': 'renozo.example' }),
      ),
    ).toBe(false)
    expect(
      isCrossOriginMutation('POST', '/api/properties', h({ origin: 'https://renozo.example', host: 'other' }), APP),
    ).toBe(false)
    expect(
      isCrossOriginMutation('POST', '/api/properties', h({ origin: 'http://localhost:3000', host: 'localhost:3000' })),
    ).toBe(false)
  })

  it('does not treat a lookalike host or another port as same-origin', () => {
    expect(
      isCrossOriginMutation(
        'POST',
        '/api/x',
        h({ origin: 'https://renozo.example.evil.test', host: 'renozo.example' }),
        APP,
      ),
    ).toBe(true)
    expect(
      isCrossOriginMutation('POST', '/api/x', h({ origin: 'http://localhost:4000', host: 'localhost:3000' })),
    ).toBe(true)
  })

  it('blocks an opaque or malformed Origin', () => {
    expect(isCrossOriginMutation('POST', '/api/x', h({ origin: 'null', host: 'renozo.example' }), APP)).toBe(true)
    expect(isCrossOriginMutation('POST', '/api/x', h({ origin: '::::', host: 'renozo.example' }), APP)).toBe(true)
  })

  it('allows requests with no Origin (server-to-server, native apps) unless the browser says cross-site', () => {
    expect(isCrossOriginMutation('POST', '/api/x', h({ host: 'renozo.example' }), APP)).toBe(false)
    expect(isCrossOriginMutation('POST', '/api/x', h({ 'sec-fetch-site': 'cross-site' }), APP)).toBe(true)
    expect(isCrossOriginMutation('POST', '/api/x', h({ 'sec-fetch-site': 'same-origin' }), APP)).toBe(false)
  })

  it('never blocks safe methods', () => {
    for (const m of ['GET', 'HEAD', 'OPTIONS']) {
      expect(
        isCrossOriginMutation(m, '/api/x', h({ origin: 'https://evil.example', host: 'renozo.example' }), APP),
      ).toBe(false)
    }
  })

  it('leaves the Razorpay webhook and the cron job alone', () => {
    const evil = h({ origin: 'https://evil.example', host: 'renozo.example' })
    expect(isCrossOriginMutation('POST', '/api/payments/razorpay/webhook', evil, APP)).toBe(false)
    expect(isCrossOriginMutation('POST', '/api/cron/memberships', evil, APP)).toBe(false)
    expect(isCrossOriginMutation('POST', '/api/payments', evil, APP)).toBe(true)
  })
})
