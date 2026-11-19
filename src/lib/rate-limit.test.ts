import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A controllable stand-in for @upstash/ratelimit: each test sets what `limit()` does.
const upstash = vi.hoisted(() => ({
  limit: vi.fn(),
  configs: [] as unknown[],
}))
vi.mock('@upstash/ratelimit', () => {
  class Ratelimit {
    static fixedWindow = (tokens: number, window: string) => ({ tokens, window })
    constructor(config: unknown) {
      upstash.configs.push(config)
    }
    limit = upstash.limit
  }
  return { Ratelimit }
})
vi.mock('@upstash/redis/cloudflare', () => ({ Redis: class {} }))

import { clientIp, memoryRateLimit, rateLimit, resetMemoryRateLimit, resetUpstashClients } from './rate-limit'

const setUpstashEnv = (on: boolean) => {
  if (on) {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token'
  } else {
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
  }
  resetUpstashClients()
}

beforeEach(() => {
  resetMemoryRateLimit()
  upstash.limit.mockReset()
  upstash.configs.length = 0
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => setUpstashEnv(false))

describe('memoryRateLimit (fixed window)', () => {
  it('allows `limit` requests per window, then blocks until the window resets', () => {
    const t0 = 1_000_000
    for (let i = 0; i < 3; i++) expect(memoryRateLimit('k', 3, 60_000, t0 + i).ok).toBe(true)
    const blocked = memoryRateLimit('k', 3, 60_000, t0 + 10)
    expect(blocked).toMatchObject({ ok: false, remaining: 0, resetAt: t0 + 60_000 })
    expect(memoryRateLimit('k', 3, 60_000, t0 + 60_000).ok).toBe(true)
  })

  it('counts keys independently', () => {
    expect(memoryRateLimit('a', 1, 60_000).ok).toBe(true)
    expect(memoryRateLimit('a', 1, 60_000).ok).toBe(false)
    expect(memoryRateLimit('b', 1, 60_000).ok).toBe(true)
  })
})

describe('rateLimit', () => {
  it('uses the in-memory limiter when Upstash is not configured', async () => {
    setUpstashEnv(false)
    const r = await rateLimit('ip:1', 2, 60_000)
    expect(r).toMatchObject({ ok: true, store: 'memory', remaining: 1 })
    expect(upstash.limit).not.toHaveBeenCalled()
  })

  it('uses Upstash with the same fixed-window limit when configured', async () => {
    setUpstashEnv(true)
    upstash.limit.mockResolvedValue({ success: false, limit: 5, remaining: 0, reset: 123 })
    const r = await rateLimit('ip:2', 5, 600_000)
    expect(r).toEqual({ ok: false, limit: 5, remaining: 0, resetAt: 123, store: 'upstash' })
    expect(upstash.limit).toHaveBeenCalledWith('ip:2')
    expect(upstash.configs[0]).toMatchObject({
      limiter: { tokens: 5, window: '600000 ms' },
      prefix: 'homeserve:ratelimit',
      analytics: false,
    })
  })

  it('reuses one limiter per (limit, window) pair', async () => {
    setUpstashEnv(true)
    upstash.limit.mockResolvedValue({ success: true, limit: 5, remaining: 4, reset: 1 })
    await rateLimit('a', 5, 1000)
    await rateLimit('b', 5, 1000)
    await rateLimit('c', 9, 1000)
    expect(upstash.configs).toHaveLength(2)
  })

  it('falls back to the in-memory limiter when Upstash throws', async () => {
    setUpstashEnv(true)
    upstash.limit.mockRejectedValue(new Error('network down'))
    const r = await rateLimit('ip:3', 1, 60_000)
    expect(r).toMatchObject({ ok: true, store: 'memory' })
    expect((await rateLimit('ip:3', 1, 60_000)).ok).toBe(false)
  })

  it('falls back to the in-memory limiter when Upstash times out (it would otherwise let everything through)', async () => {
    setUpstashEnv(true)
    upstash.limit.mockResolvedValue({ success: true, limit: 1, remaining: 1, reset: 0, reason: 'timeout' })
    expect((await rateLimit('ip:4', 1, 60_000)).store).toBe('memory')
    expect((await rateLimit('ip:4', 1, 60_000)).ok).toBe(false)
  })
})

describe('clientIp', () => {
  const req = (headers: Record<string, string>) => new Request('http://test', { headers })

  it('prefers x-real-ip', () => {
    expect(clientIp(req({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9, 2.2.2.2' }))).toBe('1.1.1.1')
  })

  it('falls back to the first x-forwarded-for entry, then "unknown"', () => {
    expect(clientIp(req({ 'x-forwarded-for': '3.3.3.3, 4.4.4.4' }))).toBe('3.3.3.3')
    expect(clientIp(req({}))).toBe('unknown')
  })
})
