import { describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'

// T2.8: "not homeowner, not contractor" used to mean "admin, sees everything". Now it needs aal2.
const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))

import { GET } from './route'

const ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

const setup = (role: string, aal: 'aal1' | 'aal2') => {
  state.server = fakeSupabase(() => ({}), { id: 'u1' }, aal)
  state.admin = fakeSupabase((c) => {
    if (c.table === 'user_profiles') return { data: { role } }
    if (c.table === 'bookings') return { data: { id: ID } }
    return {}
  })
}

const get = async () =>
  (await GET(new Request(`http://test/api/bookings/${ID}`) as any, { params: Promise.resolve({ id: ID }) })).status

describe('GET /api/bookings/[id]', () => {
  it('lets an MFA-verified admin read any booking, unscoped', async () => {
    setup('admin', 'aal2')
    expect(await get()).toBe(200)
    const [q] = state.admin.where('bookings')
    expect(q.filters.map(([, col]: [string, string]) => col)).toEqual(['id'])
  })

  it('refuses an admin whose session has not passed MFA', async () => {
    setup('admin', 'aal1')
    expect(await get()).toBe(403)
    expect(state.admin.where('bookings')).toHaveLength(0)
  })

  it('scopes a homeowner to their own bookings', async () => {
    setup('homeowner', 'aal1')
    expect(await get()).toBe(200)
    const [q] = state.admin.where('bookings')
    expect(state.admin.filterValue(q, 'eq', 'homeowner_id')).toBe('u1')
  })

  it('scopes a contractor to their assigned jobs', async () => {
    setup('contractor', 'aal1')
    expect(await get()).toBe(200)
    expect(state.admin.filterValue(state.admin.where('bookings')[0], 'eq', 'contractor_id')).toBe('u1')
  })
})
