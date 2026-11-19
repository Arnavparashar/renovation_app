import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any, authOk: true }))

vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () =>
    state.authOk
      ? { ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }
      : { ok: false, response: Response.json({ error: 'Forbidden' }, { status: 403 }) },
}))

import { POST } from './route'

const valid = {
  request_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  customer_name: 'Asha Verma',
  customer_mobile: '98765 43210',
  customer_email: 'asha@example.com',
  project_address: '12 Main Road, Noida',
  project_title: 'Kitchen remodel',
  line_items: [
    { category: 'Civil Work', description: 'Tiling', qty: 100, unit: 'sqft', rate: 150, amount: 1 },
    { category: 'Carpentry', description: 'Cabinets', qty: 1, unit: 'lot', rate: 50000, amount: 1 },
  ],
  // Values a tampered browser might send; all must be ignored.
  subtotal: 1,
  gst_amount: 1,
  total_amount: 1,
  gst_rate: 18,
  discount_amount: 5000,
  payment_schedule: [
    { milestone: 'Advance Payment', percentage: 30, amount: 1, description: 'On acceptance' },
    { milestone: 'Work in Progress', percentage: 40, amount: 1, description: 'Mid-project' },
    { milestone: 'Completion & Handover', percentage: 30, amount: 1, description: 'On completion' },
  ],
  validity_days: 30,
  status: 'sent',
}

const post = async (body: unknown) => {
  const res = await POST(
    new Request('http://test/api/quotations', { method: 'POST', body: JSON.stringify(body) }) as any,
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.authOk = true
  state.db = fakeSupabase((c) => (c.table === 'quotations' && c.op === 'insert' ? { data: { id: 'q1' } } : {}))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/quotations', () => {
  it('stores server-computed totals and ignores the totals sent by the browser', async () => {
    const { status } = await post(valid)
    expect(status).toBe(200)

    const [insert] = state.db.where('quotations', 'insert')
    const q = insert.payload
    expect(q.line_items.map((l: any) => l.amount)).toEqual([15000, 50000])
    expect(q.subtotal).toBe(65000)
    expect(q.gst_amount).toBe(11700)
    expect(q.discount_amount).toBe(5000)
    expect(q.total_amount).toBe(71700)
    expect(q.payment_schedule.map((s: any) => s.amount)).toEqual([21510, 28680, 21510])
    expect(q.customer_mobile).toBe('9876543210')
    expect(q.created_by).toBe('admin-1')
    expect(q.sent_at).toEqual(expect.any(String))

    const [lead] = state.db.where('renovation_requests', 'update')
    expect(lead.payload).toEqual({ status: 'quote_sent' })
  })

  it('rejects a payment schedule that does not add up to 100%, writing nothing', async () => {
    const { status, body } = await post({
      ...valid,
      payment_schedule: [{ milestone: 'Advance', percentage: 50, description: '' }],
    })
    expect(status).toBe(400)
    expect(body.error).toMatch(/50%/)
    expect(state.db.calls).toHaveLength(0)
  })

  it('rejects a discount larger than the total', async () => {
    const { status } = await post({ ...valid, discount_amount: 10_000_000 })
    expect(status).toBe(400)
    expect(state.db.calls).toHaveLength(0)
  })

  it.each([
    ['negative rate', { line_items: [{ qty: 1, rate: -5 }] }],
    ['no line items', { line_items: [] }],
    ['GST above 28%', { gst_rate: 50 }],
    ['bad mobile', { customer_mobile: 'abc' }],
    ['missing title', { project_title: '' }],
    ['unknown status', { status: 'accepted' }],
    ['non-uuid request id', { request_id: 'x' }],
  ])('returns 400 for invalid input: %s', async (_name, patch) => {
    const { status } = await post({ ...valid, ...patch })
    expect(status).toBe(400)
    expect(state.db.calls).toHaveLength(0)
  })

  it('returns 400 for a body that is not JSON', async () => {
    const res = await POST(new Request('http://test/api/quotations', { method: 'POST', body: 'nope' }) as any)
    expect(res.status).toBe(400)
  })

  it('requires an admin', async () => {
    state.authOk = false
    expect((await post(valid)).status).toBe(403)
  })
})
