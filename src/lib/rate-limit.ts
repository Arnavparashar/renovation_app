/**
 * Rate limiting for Next.js Edge Middleware (T2.7, PRD Q7).
 *
 * - **Distributed (preferred):** when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set,
 *   counters live in Upstash Redis via `@upstash/ratelimit`, so a limit holds across every Vercel
 *   instance and region.
 * - **Fallback:** without those variables, or if Upstash errors or times out, the in-memory,
 *   per-instance fixed-window counter below is used. It stops casual or scripted abuse from one source
 *   but is softer under traffic spread over many instances.
 *
 * Both use the same fixed-window semantics, so limits mean the same thing either way.
 *
 * This only limits requests that reach our Next.js server. Login, sign-up and password reset call
 * Supabase Auth directly from the browser and can only be throttled in the Supabase dashboard
 * (Authentication → Rate Limits).
 */
import { Ratelimit } from '@upstash/ratelimit'
// The fetch-only build: no Node.js APIs, so it runs in the Edge middleware.
import { Redis } from '@upstash/redis/cloudflare'

export interface RateLimitResult {
  ok: boolean
  limit: number
  remaining: number
  /** Epoch ms when the window resets. */
  resetAt: number
  /** Which store answered. */
  store: 'upstash' | 'memory'
}

// ── In-memory fallback ──────────────────────────────────────────────────────

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

// Cheap, approximate cap so a long-lived instance under sustained traffic doesn't grow the
// Map unbounded. Not an LRU: it just sweeps anything already expired.
const MAX_ENTRIES = 5000

function sweep(now: number) {
  if (buckets.size <= MAX_ENTRIES) return
  Array.from(buckets.entries()).some(([key, bucket]) => {
    if (bucket.resetAt <= now) buckets.delete(key)
    return buckets.size <= MAX_ENTRIES
  })
}

/** In-memory fixed-window counter. `key` should already include the route (and IP) it applies to. */
export function memoryRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  sweep(now)

  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs
    buckets.set(key, { count: 1, resetAt })
    return { ok: true, limit, remaining: limit - 1, resetAt, store: 'memory' }
  }

  if (existing.count >= limit) {
    return { ok: false, limit, remaining: 0, resetAt: existing.resetAt, store: 'memory' }
  }

  existing.count += 1
  return { ok: true, limit, remaining: limit - existing.count, resetAt: existing.resetAt, store: 'memory' }
}

/** Test helper: forget all in-memory counters. */
export function resetMemoryRateLimit() {
  buckets.clear()
}

// ── Upstash (distributed) ───────────────────────────────────────────────────

const UPSTASH_TIMEOUT_MS = 1000
const PREFIX = 'homeserve:ratelimit'

let redis: Redis | null | undefined
const limiters = new Map<string, Ratelimit>()

function getRedis(): Redis | null {
  if (redis !== undefined) return redis
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  redis = url && token ? new Redis({ url, token, enableTelemetry: false }) : null
  return redis
}

function getLimiter(limit: number, windowMs: number): Ratelimit | null {
  const client = getRedis()
  if (!client) return null
  const id = `${limit}:${windowMs}`
  let rl = limiters.get(id)
  if (!rl) {
    rl = new Ratelimit({
      redis: client,
      limiter: Ratelimit.fixedWindow(limit, `${windowMs} ms`),
      prefix: PREFIX,
      timeout: UPSTASH_TIMEOUT_MS,
      analytics: false,
    })
    limiters.set(id, rl)
  }
  return rl
}

/** Test helper: drop cached Upstash clients so env changes take effect. */
export function resetUpstashClients() {
  redis = undefined
  limiters.clear()
}

/**
 * Count one request against `key`. Uses Upstash when configured; otherwise, or when Upstash fails or
 * times out, the in-memory limiter. Never throws.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const rl = getLimiter(limit, windowMs)
  if (rl) {
    try {
      const r = await rl.limit(key)
      // On timeout @upstash/ratelimit lets the request through without counting it; count it locally instead.
      if (r.reason !== 'timeout') {
        return { ok: r.success, limit: r.limit, remaining: r.remaining, resetAt: r.reset, store: 'upstash' }
      }
      console.warn('[rate-limit] Upstash timed out; using the in-memory limiter')
    } catch (err) {
      console.error(
        '[rate-limit] Upstash error; using the in-memory limiter',
        err instanceof Error ? err.name : 'unknown',
      )
    }
  }
  return memoryRateLimit(key, limit, windowMs)
}

/**
 * Client IP for rate-limit keys: `x-real-ip` first, then the first `x-forwarded-for` entry.
 * On Vercel both headers are set by the platform's edge network; whether a client-supplied value can
 * ever reach us there is UNVERIFIED, which is why `x-real-ip` is preferred.
 */
export function clientIp(request: Request): string {
  const real = request.headers.get('x-real-ip')?.trim()
  if (real) return real
  const fwd = request.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return 'unknown'
}
