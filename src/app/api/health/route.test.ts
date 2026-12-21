import { afterEach, describe, expect, it, vi } from 'vitest'

const from = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }))

import { GET } from './route'

const chain = (result: Promise<{ error: unknown }>) => ({ select: () => ({ limit: () => result }) })

describe('GET /api/health (audit row 40)', () => {
  afterEach(() => {
    from.mockReset()
    vi.useRealTimers()
  })

  it('returns 200 ok when the database answers', async () => {
    from.mockReturnValue(chain(Promise.resolve({ error: null })))
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('returns 503 degraded, with no detail, when the database errors', async () => {
    from.mockReturnValue(chain(Promise.resolve({ error: { message: 'secret detail' } })))
    const res = await GET()
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ status: 'degraded' })
  })

  it('returns 503 when the client throws', async () => {
    from.mockImplementation(() => {
      throw new Error('missing env')
    })
    expect((await GET()).status).toBe(503)
  })

  it('returns 503 when the database hangs past the timeout', async () => {
    vi.useFakeTimers()
    from.mockReturnValue(chain(new Promise(() => {})))
    const pending = GET()
    await vi.advanceTimersByTimeAsync(3100)
    expect((await pending).status).toBe(503)
  })
})
