import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Call, type Responder } from '@/test/fake-supabase'

// Swappable fakes for the two Supabase clients the route uses.
const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))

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

const isClaim = (c: Call) => c.table === 'quotations' && c.op === 'update' && c.filters.some(([k]) => k === 'in')
const isRestore = (c: Call) => c.table === 'quotations' && c.op === 'update' && !c.filters.some(([k]) => k === 'in')

/** Happy-path admin responses; `override` can replace any of them. */
const adminResponder =
  (override: Responder = () => undefined): Responder =>
  (c) =>
    override(c) ??
    (isClaim(c) ? { data: [{ id: 'q1' }] } : c.table === 'bookings' && c.op === 'insert' ? { data: { id: 'b1' } } : {})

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
  it('creates the project and its milestones from the stored schedule, in a safe order', async () => {
    setup()
    const { status, body } = await accept()

    expect(status).toBe(200)
    expect(body).toEqual({ booking_id: 'b1' })

    const order = state.admin.calls.map((c: Call) => `${c.table}:${c.op}`)
    expect(order).toEqual(['quotations:update', 'bookings:insert', 'milestones:insert', 'renovation_requests:update'])

    const [claim] = state.admin.calls
    expect(claim.payload).toMatchObject({ status: 'accepted' })
    expect(state.admin.filterValue(claim, 'in', 'status')).toEqual(['sent', 'viewed'])

    const [msInsert] = state.admin.where('milestones', 'insert')
    expect(
      msInsert.payload.map((m: any) => [m.booking_id, m.milestone_number, m.title, m.percentage, m.amount]),
    ).toEqual([
      ['b1', 1, 'Advance Payment', 30, 30000],
      ['b1', 2, 'Work in Progress', 40, 40000],
      ['b1', 3, 'Completion & Handover', 30, 30000],
    ])
    expect(state.admin.where('renovation_requests', 'update')[0].payload).toMatchObject({ status: 'won' })
  })

  it('falls back to the standard 30/40/30 split when the quotation has no schedule', async () => {
    setup({ ...quotation, total_amount: 250000, payment_schedule: [] })
    const { status } = await accept()
    expect(status).toBe(200)
    const [msInsert] = state.admin.where('milestones', 'insert')
    expect(msInsert.payload.map((m: any) => [m.percentage, m.amount])).toEqual([
      [30, 75000],
      [40, 100000],
      [30, 75000],
    ])
  })

  it('fails clearly and changes nothing when the schedule is incomplete', async () => {
    setup({ ...quotation, payment_schedule: [{ milestone: 'Advance', percentage: 30 }] })
    const { status, body } = await accept()
    expect(status).toBe(422)
    expect(body.error).toMatch(/milestone 1 .* no valid amount.*Nothing was changed/i)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('returns 409 and creates nothing if the quotation was already claimed (double click)', async () => {
    setup(quotation, (c) => (isClaim(c) ? { data: [] } : undefined))
    const { status } = await accept()
    expect(status).toBe(409)
    expect(state.admin.where('bookings')).toHaveLength(0)
    expect(state.admin.where('milestones')).toHaveLength(0)
  })

  it('restores the quotation and returns 500 when the booking insert fails', async () => {
    setup(quotation, (c) => (c.table === 'bookings' && c.op === 'insert' ? { error: { code: 'X' } } : undefined))
    const { status, body } = await accept()
    expect(status).toBe(500)
    expect(body.error).toMatch(/Nothing was changed/)
    const restore = state.admin.calls.find(isRestore)
    expect(restore?.payload).toEqual({ status: 'sent', accepted_at: null })
    expect(state.admin.where('milestones')).toHaveLength(0)
    expect(state.admin.where('renovation_requests')).toHaveLength(0)
  })

  it('deletes the booking, restores the quotation and returns 500 when the milestone insert fails', async () => {
    setup(quotation, (c) => (c.table === 'milestones' && c.op === 'insert' ? { error: { code: 'X' } } : undefined))
    const { status, body } = await accept()
    expect(status).toBe(500)
    expect(body.error).toMatch(/payment milestones.*Nothing was changed/)

    const [del] = state.admin.where('bookings', 'delete')
    expect(state.admin.filterValue(del, 'eq', 'id')).toBe('b1')
    expect(state.admin.calls.find(isRestore)?.payload).toEqual({ status: 'sent', accepted_at: null })
    expect(state.admin.where('renovation_requests')).toHaveLength(0)
  })

  it('still succeeds if only marking the lead "won" fails (logged)', async () => {
    setup(quotation, (c) => (c.table === 'renovation_requests' ? { error: { code: 'X' } } : undefined))
    const { status } = await accept()
    expect(status).toBe(200)
    expect(console.error).toHaveBeenCalled()
  })

  it('rejects quotations that are not open', async () => {
    setup({ ...quotation, status: 'accepted' })
    expect((await accept()).status).toBe(400)
    expect(state.admin.calls).toHaveLength(0)
  })

  it('requires a signed-in user', async () => {
    setup(quotation, undefined, null)
    expect((await accept()).status).toBe(401)
  })
})
