import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RequestAuth } from '@/lib/supabase/request-auth'

const state = vi.hoisted(() => ({
  auth: { kind: 'none' } as RequestAuth,
  role: 'homeowner' as string | null,
  adminCreated: 0,
}))
vi.mock('@/lib/supabase/request-auth', () => ({ authenticateRequest: async () => state.auth }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    state.adminCreated++
    return {
      from: () => ({
        select: () => ({ eq: () => ({ single: async () => ({ data: state.role ? { role: state.role } : null }) }) }),
      }),
    }
  },
}))

import { requireAdminApi, requireAuthApi } from './api-auth'

const signedIn = (via: 'cookie' | 'bearer', aal2: boolean): RequestAuth =>
  ({ kind: 'user', via, user: { id: 'u1' }, supabase: {}, isAal2: async () => aal2 }) as unknown as RequestAuth

beforeEach(() => {
  state.auth = { kind: 'none' }
  state.role = 'homeowner'
  state.adminCreated = 0
})

describe('requireAuthApi', () => {
  it('no credentials → 401, and the service-role client is never created', async () => {
    const res = await requireAuthApi()
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.response.status).toBe(401)
    expect(state.adminCreated).toBe(0)
  })
  it('a rejected bearer token → 401, without touching the service role', async () => {
    state.auth = { kind: 'invalid', reason: 'rejected' }
    const res = await requireAuthApi()
    expect(!res.ok && res.response.status).toBe(401)
    expect(state.adminCreated).toBe(0)
  })
  it.each(['cookie', 'bearer'] as const)('a signed-in %s user is accepted with their role', async (via) => {
    state.auth = signedIn(via, false)
    const res = await requireAuthApi()
    expect(res).toMatchObject({ ok: true, userId: 'u1', role: 'homeowner', isAdmin: false })
  })
})

describe('requireAdminApi (MFA required for cookie and token alike)', () => {
  it.each(['cookie', 'bearer'] as const)('homeowner via %s → 403', async (via) => {
    state.auth = signedIn(via, true)
    const res = await requireAdminApi()
    expect(!res.ok && res.response.status).toBe(403)
  })
  it.each(['cookie', 'bearer'] as const)('admin via %s without MFA (aal1) → 403', async (via) => {
    state.role = 'admin'
    state.auth = signedIn(via, false)
    const res = await requireAdminApi()
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.response.status).toBe(403)
      expect((await res.response.json()).error).toMatch(/MFA/)
    }
  })
  it.each(['cookie', 'bearer'] as const)('admin via %s with MFA (aal2) → allowed', async (via) => {
    state.role = 'admin'
    state.auth = signedIn(via, true)
    expect(await requireAdminApi()).toMatchObject({ ok: true, isAdmin: true })
  })
  it('no credentials → 401', async () => {
    const res = await requireAdminApi()
    expect(!res.ok && res.response.status).toBe(401)
  })
})
