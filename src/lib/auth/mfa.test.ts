import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'
import { isMfaAdmin, sessionIsAal2 } from './mfa'

// requireAuthApi / requireAdminApi are tested against fake Supabase clients.
const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))

import { requireAdminApi, requireAuthApi } from '@/lib/api-auth'

const session = (role: string, aal: 'aal1' | 'aal2') => {
  state.server = fakeSupabase(() => ({}), { id: 'u1' }, aal)
  state.admin = fakeSupabase((c) => (c.table === 'user_profiles' ? { data: { role } } : {}))
}

describe('sessionIsAal2 / isMfaAdmin', () => {
  it('is true only at aal2', async () => {
    expect(await sessionIsAal2(fakeSupabase(() => ({}), { id: 'u' }, 'aal2').client)).toBe(true)
    expect(await sessionIsAal2(fakeSupabase(() => ({}), { id: 'u' }, 'aal1').client)).toBe(false)
  })

  it('fails closed if the MFA lookup throws', async () => {
    const broken = { auth: { mfa: { getAuthenticatorAssuranceLevel: async () => Promise.reject(new Error('x')) } } }
    expect(await sessionIsAal2(broken)).toBe(false)
  })

  it('needs both the admin role and aal2', async () => {
    const aal2 = fakeSupabase(() => ({}), { id: 'u' }, 'aal2').client
    const aal1 = fakeSupabase(() => ({}), { id: 'u' }, 'aal1').client
    expect(await isMfaAdmin(aal2, 'admin')).toBe(true)
    expect(await isMfaAdmin(aal1, 'admin')).toBe(false)
    expect(await isMfaAdmin(aal2, 'homeowner')).toBe(false)
    expect(await isMfaAdmin(aal2, null)).toBe(false)
  })
})

describe('requireAuthApi / requireAdminApi', () => {
  beforeEach(() => session('homeowner', 'aal1'))

  it('marks an admin with a password-only (aal1) session as NOT admin', async () => {
    session('admin', 'aal1')
    const r = await requireAuthApi()
    expect(r).toMatchObject({ ok: true, role: 'admin', isAdmin: false })
  })

  it('marks an MFA-verified admin as admin', async () => {
    session('admin', 'aal2')
    expect(await requireAuthApi()).toMatchObject({ ok: true, isAdmin: true })
  })

  it('requireAdminApi refuses an aal1 admin with an MFA message', async () => {
    session('admin', 'aal1')
    const r = await requireAdminApi()
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.response.status).toBe(403)
    expect((await r.response.json()).error).toMatch(/MFA/)
  })

  it('requireAdminApi refuses non-admins and accepts an aal2 admin', async () => {
    session('homeowner', 'aal2')
    expect((await requireAdminApi()).ok).toBe(false)
    session('admin', 'aal2')
    expect((await requireAdminApi()).ok).toBe(true)
  })

  it('returns 401 without a user', async () => {
    state.server = fakeSupabase(() => ({}), null)
    const r = await requireAuthApi()
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.response.status).toBe(401)
  })
})
