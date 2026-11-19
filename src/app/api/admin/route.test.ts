import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Responder } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any }))
const razorpay = vi.hoisted(() => ({
  createRazorpayOrder: vi.fn(async ({ amount }: { amount: number }) => ({ id: 'order_1', amount: amount * 100 })),
}))

vi.mock('@/lib/api-auth', () => ({
  requireAuthApi: async () => ({ ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }),
  requireAdminApi: async () => ({ ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }),
}))
vi.mock('@/lib/razorpay', () => razorpay)
vi.mock('@/lib/notifications', () => ({ sendNotification: vi.fn(async () => undefined) }))

import { PUT } from './route'

const BOOKING_ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'
const booking = {
  id: BOOKING_ID,
  contractor_id: 'c1',
  homeowner_id: 'h1',
  total_amount: 100000,
  booking_number: 'HSP-1',
}

const setup = (milestone: object | null) => {
  const responder: Responder = (c) => {
    if (c.table === 'bookings' && c.op === 'select') return { data: booking }
    if (c.table === 'milestones' && c.op === 'select') return { data: milestone }
    if (c.table === 'user_profiles') return { data: { full_name: 'Asha', phone: '9999999999' } }
    return {}
  }
  state.db = fakeSupabase(responder)
}

const request = async (milestone_number: number) => {
  const res = await PUT(
    new Request('http://test/api/admin', {
      method: 'PUT',
      body: JSON.stringify({ booking_id: BOOKING_ID, milestone_number }),
    }),
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  razorpay.createRazorpayOrder.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('PUT /api/admin (request the next milestone payment)', () => {
  it('charges the STORED amount: 30% milestone of a 30/40/30 project, not a recalculated 40%', async () => {
    setup({ id: 'm3', milestone_number: 3, title: 'Completion & Handover', percentage: 30, amount: 30000 })
    const { status, body } = await request(3)

    expect(status).toBe(200)
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 30000 }))
    expect(state.db.where('payments', 'insert')[0].payload).toMatchObject({ amount: 30000, milestone_id: 'm3' })
    expect(body.razorpay.amount).toBe(3000000)
    expect(state.db.where('milestones', 'update')[0].payload).toMatchObject({ status: 'completed' })
  })

  it('charges a legacy 20/40/40 project its stored amount too', async () => {
    setup({ id: 'm3', milestone_number: 3, title: 'Completion & Handover', percentage: 40, amount: 40000 })
    await request(3)
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 40000 }))
  })

  it('fails clearly, changes nothing and creates no order when the stored amount is missing', async () => {
    setup({ id: 'm2', milestone_number: 2, title: 'Mid', percentage: 40, amount: null })
    const { status, body } = await request(2)

    expect(status).toBe(422)
    expect(body.error).toMatch(/no stored amount.*Nothing was changed/)
    expect(state.db.where('milestones', 'update')).toHaveLength(0)
    expect(state.db.where('payments')).toHaveLength(0)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })

  it('returns 404 and changes nothing when the milestone does not exist', async () => {
    setup(null)
    const { status } = await request(4)
    expect(status).toBe(404)
    expect(state.db.where('milestones', 'update')).toHaveLength(0)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })
})
