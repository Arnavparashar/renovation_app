import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
const razorpay = vi.hoisted(() => ({ createRazorpayOrder: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/razorpay', () => razorpay)

import { POST } from './route'

const BOOKING = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

interface Opts {
  bookingStatus?: string
  amount?: unknown
  upsertError?: boolean
}
const setup = ({ bookingStatus = 'in_progress', amount = 30000, upsertError = false }: Opts = {}) => {
  state.server = fakeSupabase(() => ({}), { id: 'h1' })
  state.admin = fakeSupabase((c: Call) => {
    if (c.table === 'bookings')
      return { data: { id: BOOKING, homeowner_id: 'h1', booking_type: 'project', status: bookingStatus } }
    if (c.table === 'milestones') return { data: { id: 'm1', status: 'completed', amount } }
    if (c.table === 'payments' && c.op === 'select') return { data: null }
    if (c.table === 'payments' && c.op === 'upsert') return upsertError ? { error: { code: 'X' } } : {}
    return {}
  })
}

const pay = async () => {
  const res = await POST(
    new NextRequest('http://test/api/payments/milestone', {
      method: 'POST',
      body: JSON.stringify({ booking_id: BOOKING, milestone_number: 1 }),
    }),
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  razorpay.createRazorpayOrder.mockReset()
  razorpay.createRazorpayOrder.mockResolvedValue({ id: 'order_1' })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/payments/milestone (T2.10)', () => {
  it('creates an order for the stored amount and records it', async () => {
    setup()
    const { status, body } = await pay()
    expect(status).toBe(200)
    expect(body.razorpay).toEqual({ order_id: 'order_1', amount: 3000000, currency: 'INR' })
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 30000 }))
    expect(state.admin.where('payments', 'upsert')[0].payload).toMatchObject({
      razorpay_order_id: 'order_1',
      amount: 30000,
    })
  })

  it.each(['cancelled', 'refunded'])('refuses payment on a %s project', async (bookingStatus) => {
    setup({ bookingStatus })
    expect((await pay()).status).toBe(409)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })

  it('fails clearly (no order) when the stored amount is missing; never recalculates', async () => {
    setup({ amount: null })
    const { status, body } = await pay()
    expect(status).toBe(422)
    expect(body.error).toMatch(/no valid amount/)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })

  it('returns 502 when Razorpay cannot create the order, and records nothing', async () => {
    setup()
    razorpay.createRazorpayOrder.mockRejectedValue(new Error('gateway down'))
    expect((await pay()).status).toBe(502)
    expect(state.admin.where('payments', 'upsert')).toHaveLength(0)
  })

  it('returns 500 instead of an unusable order when the payment record cannot be saved', async () => {
    setup({ upsertError: true })
    const { status, body } = await pay()
    expect(status).toBe(500)
    expect(body).not.toHaveProperty('razorpay')
  })
})
