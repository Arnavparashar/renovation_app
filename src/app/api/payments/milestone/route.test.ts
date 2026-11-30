import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'
import { bearerCaller } from '@/test/token-auth'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
const razorpay = vi.hoisted(() => ({ createRazorpayOrder: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/razorpay', () => razorpay)
const token = vi.hoisted(() => ({ auth: null as unknown }))
vi.mock('@/lib/supabase/request-auth', async (importActual) =>
  (await import('@/test/token-auth')).tokenAuthMock(token, await importActual()),
)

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

describe('POST /api/payments/milestone: mobile token callers (T8.3b)', () => {
  afterEach(() => {
    token.auth = null
  })

  /** Like setup(), but the booking only comes back when the query is scoped to its real owner h1. */
  const setupOwnedBy = (owner: string) => {
    setup()
    const base = state.admin
    state.admin = fakeSupabase((c: Call) => {
      if (c.table === 'bookings') {
        const scopedTo = c.filters.find(([k, col]) => k === 'eq' && col === 'homeowner_id')?.[2]
        return scopedTo === owner
          ? { data: { id: BOOKING, homeowner_id: owner, booking_type: 'project', status: 'in_progress' } }
          : { data: null }
      }
      if (c.table === 'milestones') return { data: { id: 'm1', status: 'completed', amount: 30000 } }
      if (c.table === 'payments' && c.op === 'select') return { data: null }
      return {}
    })
    return base
  }

  it("a token user cannot pay (or open an order on) another user's booking", async () => {
    setupOwnedBy('h1')
    token.auth = bearerCaller('token-intruder', state.server.client)
    const { status } = await pay()
    expect(status).toBe(404)
    expect(state.admin.filterValue(state.admin.where('bookings')[0], 'eq', 'homeowner_id')).toBe('token-intruder')
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
    expect(state.admin.where('payments', 'upsert')).toHaveLength(0)
  })

  it('the owner using a token gets an order for the stored amount', async () => {
    setupOwnedBy('h1')
    token.auth = bearerCaller('h1', state.server.client)
    expect((await pay()).status).toBe(200)
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledTimes(1)
  })
})
