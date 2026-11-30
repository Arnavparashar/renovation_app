import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Call } from '@/test/fake-supabase'
import { bearerCaller } from '@/test/token-auth'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
const token = vi.hoisted(() => ({ auth: null as unknown }))
vi.mock('@/lib/supabase/request-auth', async (importActual) =>
  (await import('@/test/token-auth')).tokenAuthMock(token, await importActual()),
)

import { PATCH } from './route'

const ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

const setup = (booking: { status: string; booking_type?: string; contractor_id?: string }, matches = true) => {
  state.server = fakeSupabase(() => ({}), { id: 'c1' })
  state.admin = fakeSupabase((c: Call) => {
    if (c.table === 'bookings' && c.op === 'select')
      return { data: { contractor_id: 'c1', booking_type: 'instant', ...booking } }
    if (c.table === 'bookings' && c.op === 'update') return { data: matches ? { id: ID, ...c.payload } : null }
    return {}
  })
}

const patch = async (status: string) => {
  const res = await PATCH(
    new Request(`http://test/api/bookings/${ID}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    {
      params: Promise.resolve({ id: ID }),
    },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('PATCH /api/bookings/[id]/status (contractor, T2.9)', () => {
  it('starts an assigned job, conditionally on it still being assigned', async () => {
    setup({ status: 'assigned' })
    expect((await patch('in_progress')).status).toBe(200)
    const [u] = state.admin.where('bookings', 'update')
    expect(u.payload).toEqual({ status: 'in_progress' })
    expect(state.admin.filterValue(u, 'in', 'status')).toEqual(['assigned'])
    expect(state.admin.filterValue(u, 'eq', 'contractor_id')).toBe('c1')
  })

  it('completes an in-progress instant job', async () => {
    setup({ status: 'in_progress' })
    expect((await patch('completed')).status).toBe(200)
    expect(state.admin.where('bookings', 'update')[0].payload).toMatchObject({ completed_at: expect.any(String) })
  })

  it.each(['cancelled', 'completed', 'refunded', 'pending'])('refuses to restart a %s job', async (current) => {
    setup({ status: current })
    expect((await patch('in_progress')).status).toBe(409)
    expect(state.admin.where('bookings', 'update')).toHaveLength(0)
  })

  it('refuses to complete a job that was never started', async () => {
    setup({ status: 'assigned' })
    expect((await patch('completed')).status).toBe(409)
  })

  it('still never lets a contractor complete a project booking', async () => {
    setup({ status: 'in_progress', booking_type: 'project' })
    expect((await patch('completed')).status).toBe(403)
  })

  it('returns 409 if the job changed between the read and the write', async () => {
    setup({ status: 'assigned' }, false)
    expect((await patch('in_progress')).status).toBe(409)
  })

  it('only the assigned contractor may change it', async () => {
    setup({ status: 'assigned', contractor_id: 'other' })
    expect((await patch('in_progress')).status).toBe(403)
  })
})

describe('PATCH /api/bookings/[id]/status: mobile token callers (T8.3b)', () => {
  afterEach(() => {
    token.auth = null
  })

  it("a token user cannot change another contractor's booking, and nothing is written", async () => {
    setup({ status: 'assigned' }) // assigned to c1
    token.auth = bearerCaller('token-intruder', state.server.client)
    expect((await patch('in_progress')).status).toBe(403)
    expect(state.admin.where('bookings', 'update')).toHaveLength(0)
  })

  it('the assigned contractor using a token can start the job', async () => {
    setup({ status: 'assigned' })
    token.auth = bearerCaller('c1', state.server.client)
    expect((await patch('in_progress')).status).toBe(200)
    expect(state.admin.where('bookings', 'update')).toHaveLength(1)
  })
})
