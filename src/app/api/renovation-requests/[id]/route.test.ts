import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any }))

vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () => ({ ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }),
  requireAuthApi: async () => ({ ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }),
}))

import { PATCH } from './route'

const ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

const patch = async (id: string, body: unknown) => {
  const res = await PATCH(
    new Request(`http://test/api/renovation-requests/${id}`, { method: 'PATCH', body: JSON.stringify(body) }) as any,
    { params: Promise.resolve({ id }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.db = fakeSupabase(() => ({}))
})

describe('PATCH /api/renovation-requests/[id]', () => {
  it('writes only the whitelisted fields that were sent', async () => {
    const { status } = await patch(ID, { status: 'qualified', admin_notes: 'Called back', user_id: 'x', mobile: '1' })
    expect(status).toBe(200)
    const [update] = state.db.where('renovation_requests', 'update')
    expect(update.payload).toEqual({ status: 'qualified', admin_notes: 'Called back' })
    expect(state.db.filterValue(update, 'eq', 'id')).toBe(ID)
  })

  it('rejects an unknown status without writing', async () => {
    const { status } = await patch(ID, { status: 'bribed' })
    expect(status).toBe(400)
    expect(state.db.calls).toHaveLength(0)
  })

  it('rejects an id that is not a UUID', async () => {
    expect((await patch('abc', { status: 'won' })).status).toBe(400)
    expect(state.db.calls).toHaveLength(0)
  })
})
