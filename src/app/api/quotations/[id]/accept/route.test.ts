import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Call, type Responder } from '@/test/fake-supabase'
import { bearerCaller } from '@/test/token-auth'

// Swappable fakes for the two Supabase clients the route uses.
const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
const token = vi.hoisted(() => ({ auth: null as unknown }))
vi.mock('@/lib/supabase/request-auth', async (importActual) =>
  (await import('@/test/token-auth')).tokenAuthMock(token, await importActual()),
)

import { POST } from './route'

const quotation = {
  id: 'q1',
  status: 'sent',
  accepted_at: null,
  total_amount: 100000,
  request_id: 'r1',
  project_title: 'Kitchen remodel',
  project_scope: 'Full kitchen',
  project_address: '12 Main Road, Noida',
  project_area_sqft: null,
  payment_schedule: [
    { milestone: 'Advance Payment', percentage: 30, amount: 30000, description: 'On acceptance of quotation' },
    { milestone: 'Work in Progress', percentage: 40, amount: 40000, description: 'Mid-project milestone' },
    { milestone: 'Completion & Handover', percentage: 30, amount: 30000, description: 'On project completion' },
  ],
}

/** Happy-path admin response: accept_quotation returns the new booking id. `override` can replace it. */
const adminResponder =
  (override: Responder = () => undefined): Responder =>
  (c) =>
    override(c) ?? (c.op === 'rpc' && c.table === 'accept_quotation' ? { data: 'b1' } : {})

const setup = (q: object = quotation, override?: Responder, user: { id: string } | null = { id: 'home-1' }) => {
  state.server = fakeSupabase((c) => (c.table === 'quotations' ? { data: q } : {}), user)
  state.admin = fakeSupabase(adminResponder(override))
}

const accept = async () => {
  const res = await POST(new Request('http://test/api/quotations/q1/accept', { method: 'POST' }) as any, {
    params: Promise.resolve({ id: 'q1' }),
  })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/quotations/[id]/accept', () => {
  it('accepts in ONE database call (accept_quotation) with the milestones from the stored schedule', async () => {
    setup()
    const { status, body } = await accept()

    expect(status).toBe(200)
    expect(body).toEqual({ booking_id: 'b1' })

    // No separate writes: the claim, booking, milestones and lead update all happen inside the function.
    expect(state.admin.calls.map((c: Call) => `${c.table}:${c.op}`)).toEqual(['accept_quotation:rpc'])
    const [call] = state.admin.calls
    expect(call.payload).toMatchObject({
      p_quotation_id: 'q1',
      p_homeowner_id: 'home-1',
      p_city: 'Noida',
    })
    expect(call.payload.p_booking_number).toMatch(/^HSP-\d{8}-\d{4}$/)
    expect(
      call.payload.p_milestones.map((m: any) => [m.milestone_number, m.title, m.percentage, m.amount, m.status]),
    ).toEqual([
      [1, 'Advance Payment', 30, 30000, 'pending'],
      [2, 'Work in Progress', 40, 40000, 'pending'],
      [3, 'Completion & Handover', 30, 30000, 'pending'],
    ])
  })

  it('falls back to the standard 30/40/30 split when the quotation has no schedule', async () => {
    setup({ ...quotation, total_amount: 250000, payment_schedule: [] })
    const { status } = await accept()
    expect(status).toBe(200)
    const [call] = state.admin.calls
    expect(call.payload.p_milestones.map((m: any) => [m.percentage, m.amount])).toEqual([
      [30, 75000],
      [40, 100000],
      [30, 75000],
    ])
  })

  it('uses Delhi as the city when the address has none', async () => {
    setup({ ...quotation, project_address: null })
    expect((await accept()).status).toBe(200)
    expect(state.admin.calls[0].payload.p_city).toBe('Delhi')
  })

  it('fails clearly and changes nothing when the schedule is incomplete', async () => {
    setup({ ...quotation, payment_schedule: [{ milestone: 'Advance', percentage: 30 }] })
    const { status, body } = await accept()
    expect(status).toBe(422)
    expect(body.error).toMatch(/milestone 1 .* no valid amount.*Nothing was changed/i)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('returns 409 if the quotation was already claimed (double click: the function raises HS409)', async () => {
    setup(quotation, (c) => (c.op === 'rpc' ? { error: { code: 'HS409' } } : undefined))
    const { status, body } = await accept()
    expect(status).toBe(409)
    expect(body.error).toMatch(/already been accepted/)
    expect(state.admin.calls).toHaveLength(1)
  })

  it.each([
    ['a database error', { error: { code: '23502' } }],
    ['no booking id returned', { data: null }],
  ])('returns 500 with "Nothing was changed" on %s, and makes no clean-up writes', async (_l, reply) => {
    setup(quotation, (c) => (c.op === 'rpc' ? reply : undefined))
    const { status, body } = await accept()
    expect(status).toBe(500)
    expect(body.error).toMatch(/Nothing was changed/)
    // The transaction rolled back: there is nothing to undo by hand.
    expect(state.admin.calls.map((c: Call) => c.op)).toEqual(['rpc'])
    expect(console.error).toHaveBeenCalled()
  })

  it('rejects quotations that are not open', async () => {
    setup({ ...quotation, status: 'accepted' })
    expect((await accept()).status).toBe(400)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('returns 404 when the customer cannot see the quotation (not theirs, RLS)', async () => {
    setup(null as any)
    expect((await accept()).status).toBe(404)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('requires a signed-in user', async () => {
    setup(quotation, undefined, null)
    expect((await accept()).status).toBe(401)
    expect(state.admin.calls).toHaveLength(0)
  })
})

describe('POST /api/quotations/[id]/accept: mobile token callers (T8.3b)', () => {
  afterEach(() => {
    token.auth = null
  })

  it("a token user cannot accept another user's quote: RLS on their own client hides it, nothing is written", async () => {
    setup(quotation)
    // The token user's user-scoped client (RLS) does not return someone else's quotation.
    token.auth = bearerCaller('token-intruder', fakeSupabase(() => ({ data: null }), { id: 'token-intruder' }).client)
    expect((await accept()).status).toBe(404)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('the owner using a token accepts in one call, as the homeowner, with the 30/40/30 schedule', async () => {
    setup(quotation)
    token.auth = bearerCaller('home-1', state.server.client)
    expect((await accept()).status).toBe(200)
    const [call] = state.admin.where('accept_quotation', 'rpc')
    expect(call.payload.p_homeowner_id).toBe('home-1')
    expect(call.payload.p_milestones.map((m: any) => m.percentage)).toEqual([30, 40, 30])
  })

  it('a double click from the app still gets 409', async () => {
    setup(quotation, (c) => (c.op === 'rpc' ? { error: { code: 'HS409' } } : undefined))
    token.auth = bearerCaller('home-1', state.server.client)
    expect((await accept()).status).toBe(409)
    expect(state.admin.calls).toHaveLength(1)
  })
})
