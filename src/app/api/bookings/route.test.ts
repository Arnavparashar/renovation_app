import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Responder } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
const razorpay = vi.hoisted(() => ({
  createRazorpayOrder: vi.fn(async ({ amount }: { amount: number }) => ({ id: 'order_1', amount: amount * 100 })),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/razorpay', () => razorpay)
vi.mock('@/lib/notifications', () => ({ sendNotification: vi.fn(async () => undefined) }))

import { POST } from './route'

const service = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Kitchen',
  category: 'Modular Kitchen',
  base_price: 200000,
  price_unit: 'fixed',
}

const setup = (firstMilestone: object | null, opts: { role?: string; serviceActive?: boolean } = {}) => {
  const { role = 'homeowner', serviceActive = true } = opts
  state.server = fakeSupabase(() => ({}), { id: 'home-1', email: 'h@example.com' })
  const responder: Responder = (c) => {
    // Like the database: an inactive (or unknown) service doesn't match the is_active = true filter.
    if (c.table === 'services') {
      const wantsActive = state.admin.filterValue(c, 'eq', 'is_active') === true
      return serviceActive || !wantsActive ? { data: service } : { error: { code: 'PGRST116' } }
    }
    if (c.table === 'user_profiles' && c.columns === 'role') return { data: { role } }
    if (c.table === 'bookings' && c.op === 'insert') return { data: { id: 'b1', booking_number: 'HSA-1' } }
    if (c.table === 'milestones' && c.op === 'select') return { data: firstMilestone }
    if (c.table === 'user_profiles') return { data: { full_name: 'Asha', phone: '9999999999' } }
    return {}
  }
  state.admin = fakeSupabase(responder)
}

const create = async (booking_type: 'project' | 'instant') => {
  const res = await POST(
    new Request('http://test/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        service_id: service.id,
        booking_type,
        description: 'Full modular kitchen with new cabinets and countertop',
        address: '12 Main Road, Sector 50',
        city: 'Noida',
        scheduled_date: '2026-12-01',
        scheduled_time: '10:00',
      }),
    }),
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  razorpay.createRazorpayOrder.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/bookings: first payment', () => {
  it("project: charges milestone 1's STORED amount (from the DB trigger), not a recalculated share", async () => {
    setup({ id: 'm1', amount: 60000 }) // 30% of 200000, as stored
    const { status, body } = await create('project')

    expect(status).toBe(201)
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 60000 }))
    expect(state.admin.where('payments', 'insert')[0].payload).toMatchObject({
      amount: 60000,
      payment_type: 'milestone_1',
    })
    expect(body.razorpay.amount).toBe(6000000)
  })

  it('project: fails clearly and deletes the booking when milestone 1 is missing (no recalculation)', async () => {
    setup(null)
    const { status, body } = await create('project')

    expect(status).toBe(500)
    expect(body.error).toMatch(/first payment.*Nothing was saved/)
    const [del] = state.admin.where('bookings', 'delete')
    expect(state.admin.filterValue(del, 'eq', 'id')).toBe('b1')
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
    expect(state.admin.where('payments')).toHaveLength(0)
  })

  it('project: also fails clearly when milestone 1 has no amount', async () => {
    setup({ id: 'm1', amount: null })
    expect((await create('project')).status).toBe(500)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })

  it('instant: still charges the full total upfront and does not look up milestones', async () => {
    setup(null)
    const { status } = await create('instant')
    expect(status).toBe(201)
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledWith(expect.objectContaining({ amount: 200000 }))
    expect(state.admin.where('milestones')).toHaveLength(0)
  })
})

describe('POST /api/bookings: who can book what', () => {
  it('rejects an inactive or unknown service with 404 and writes nothing', async () => {
    setup(null, { serviceActive: false })
    const { status, body } = await create('instant')

    expect(status).toBe(404)
    expect(body.error).toBe('Service not found')
    const [svc] = state.admin.where('services')
    expect(state.admin.filterValue(svc, 'eq', 'is_active')).toBe(true)
    expect(state.admin.where('bookings')).toHaveLength(0)
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled()
  })

  it.each(['contractor', 'admin'])(
    'rejects a %s account with 403 before touching services or bookings',
    async (role) => {
      setup(null, { role })
      const { status } = await create('instant')

      expect(status).toBe(403)
      expect(state.admin.where('services')).toHaveLength(0)
      expect(state.admin.where('bookings')).toHaveLength(0)
    },
  )

  it('still rejects a signed-out caller with 401', async () => {
    setup(null)
    state.server = fakeSupabase(() => ({}), null)
    expect((await create('instant')).status).toBe(401)
    expect(state.admin.calls).toHaveLength(0)
  })
})
