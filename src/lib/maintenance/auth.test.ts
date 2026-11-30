import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RequestAuth } from '@/lib/supabase/request-auth'

// requireUser / requireAdmin gate the 17 maintenance and admin-maintenance routes (T8.3b).
const state = vi.hoisted(() => ({ auth: { kind: 'none' } as unknown, role: 'homeowner', adminCreated: 0 }))
vi.mock('@/lib/supabase/request-auth', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/supabase/request-auth')>()),
  authenticateRequest: async () => state.auth,
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    state.adminCreated++
    return {
      from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { role: state.role } }) }) }) }),
    }
  },
}))

import { requireAdmin, requireUser } from './auth'

const caller = (via: 'cookie' | 'bearer', aal2: boolean) =>
  ({ kind: 'user', via, user: { id: 'u1' }, supabase: {}, isAal2: async () => aal2 }) as unknown as RequestAuth

beforeEach(() => {
  state.auth = { kind: 'none' }
  state.role = 'homeowner'
  state.adminCreated = 0
})

describe('maintenance requireUser / requireAdmin', () => {
  it.each([
    ['no credentials', { kind: 'none' }],
    ['a rejected token', { kind: 'invalid', reason: 'rejected' }],
  ])('%s → 401 without creating the service-role client', async (_l, auth) => {
    state.auth = auth
    const res = await requireUser()
    expect(!res.ok && res.res.status).toBe(401)
    expect(state.adminCreated).toBe(0)
  })

  it.each(['cookie', 'bearer'] as const)('a %s homeowner is a user but not an admin', async (via) => {
    state.auth = caller(via, true)
    expect(await requireUser()).toMatchObject({ ok: true, role: 'homeowner', isAdmin: false })
    const res = await requireAdmin()
    expect(!res.ok && res.res.status).toBe(403)
  })

  it.each(['cookie', 'bearer'] as const)('a %s admin without MFA is refused', async (via) => {
    state.role = 'admin'
    state.auth = caller(via, false)
    const res = await requireAdmin()
    expect(res.ok).toBe(false)
    if (!res.ok) expect((await res.res.json()).error).toMatch(/MFA/)
  })

  it.each(['cookie', 'bearer'] as const)('a %s admin with MFA is allowed', async (via) => {
    state.role = 'admin'
    state.auth = caller(via, true)
    expect(await requireAdmin()).toMatchObject({ ok: true, isAdmin: true })
  })
})
