import { describe, expect, it } from 'vitest'
import { describeRequestError } from './request-error-log'

describe('describeRequestError', () => {
  const ctx = { routePath: '/api/bookings/[id]', routeType: 'route' }

  it('keeps identifiers only: no query string, no message', () => {
    const err = Object.assign(new TypeError('customer said: call me on 98xxxxxx'), { digest: 'abc123' })
    const out = describeRequestError(err, { path: '/api/bookings/42?token=secret', method: 'GET' }, ctx)
    expect(out).toEqual({
      digest: 'abc123',
      name: 'TypeError',
      method: 'GET',
      path: '/api/bookings/42',
      route: '/api/bookings/[id]',
      routeType: 'route',
    })
    expect(JSON.stringify(out)).not.toMatch(/customer|secret|98x/)
  })

  it('copes with a thrown non-error', () => {
    const out = describeRequestError('boom', { path: '/x', method: 'POST' }, ctx)
    expect(out.name).toBe('Error')
    expect(out.digest).toBeUndefined()
  })
})
