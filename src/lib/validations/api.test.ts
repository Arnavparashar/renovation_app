import { describe, expect, it } from 'vitest'
import {
  assignContractorSchema,
  completeMilestoneSchema,
  isUuid,
  leadUpdateSchema,
  milestonePaymentSchema,
  parseBody,
  projectMessageSchema,
  projectUpdateSchema,
  razorpayConfirmSchema,
  serviceUpdateSchema,
  siteVisitSchema,
  themeSaveSchema,
  warrantyRequestSchema,
} from './api'

const ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'
const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => schema.safeParse(v).success

describe('parseBody', () => {
  const post = (body: string) => new Request('http://test', { method: 'POST', body })

  it('returns the parsed data for a valid body', async () => {
    const r = await parseBody(post(JSON.stringify({ deviceId: ID })), themeSaveSchema)
    expect(r).toEqual({ ok: true, data: { deviceId: ID } })
  })

  it('returns 400 with the first validation message', async () => {
    const r = await parseBody(post(JSON.stringify({ deviceId: 'nope' })), themeSaveSchema)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.response.status).toBe(400)
    expect((await r.response.json()).error).toBe('Invalid id')
  })

  it('returns 400 for a body that is not JSON', async () => {
    const r = await parseBody(post('{oops'), themeSaveSchema)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect((await r.response.json()).error).toBe('Request body must be JSON')
  })
})

describe('isUuid', () => {
  it('accepts UUIDs only', () => {
    expect(isUuid(ID)).toBe(true)
    expect(isUuid('b1')).toBe(false)
    expect(isUuid(null)).toBe(false)
  })
})

describe('payment schemas', () => {
  const sig = 'a'.repeat(64)
  it('razorpayConfirmSchema needs all three fields and a hex SHA-256 signature', () => {
    expect(
      ok(razorpayConfirmSchema, {
        razorpay_order_id: 'order_1',
        razorpay_payment_id: 'pay_1',
        razorpay_signature: sig,
      }),
    ).toBe(true)
    expect(ok(razorpayConfirmSchema, { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1' })).toBe(false)
    expect(
      ok(razorpayConfirmSchema, { razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 'zz' }),
    ).toBe(false)
  })

  it('milestonePaymentSchema needs a booking UUID and an integer milestone 1–20', () => {
    expect(ok(milestonePaymentSchema, { booking_id: ID, milestone_number: 2 })).toBe(true)
    expect(ok(milestonePaymentSchema, { booking_id: ID, milestone_number: '2' })).toBe(false)
    expect(ok(milestonePaymentSchema, { booking_id: ID, milestone_number: 0 })).toBe(false)
    expect(ok(milestonePaymentSchema, { booking_id: 'b1', milestone_number: 1 })).toBe(false)
  })
})

describe('admin booking schemas', () => {
  it('assignContractorSchema needs two UUIDs', () => {
    expect(ok(assignContractorSchema, { booking_id: ID, contractor_id: ID })).toBe(true)
    expect(ok(assignContractorSchema, { booking_id: ID })).toBe(false)
  })

  it('completeMilestoneSchema bounds the notes', () => {
    expect(ok(completeMilestoneSchema, { booking_id: ID, milestone_number: 1, notes: 'done' })).toBe(true)
    expect(ok(completeMilestoneSchema, { booking_id: ID, milestone_number: 1, notes: 'x'.repeat(2001) })).toBe(false)
  })
})

describe('project schemas', () => {
  it('projectMessageSchema needs a body or an https attachment, and bounds both', () => {
    expect(ok(projectMessageSchema, { booking_id: ID, body: 'Hello' })).toBe(true)
    expect(ok(projectMessageSchema, { booking_id: ID, attachment_urls: ['https://x.test/a.jpg'] })).toBe(true)
    expect(ok(projectMessageSchema, { booking_id: ID, body: '   ' })).toBe(false)
    expect(ok(projectMessageSchema, { booking_id: ID, attachment_urls: ['javascript:alert(1)'] })).toBe(false)
    expect(ok(projectMessageSchema, { booking_id: ID, attachment_urls: ['http://x.test/a.jpg'] })).toBe(false)
    expect(ok(projectMessageSchema, { booking_id: ID, body: 'x'.repeat(5001) })).toBe(false)
  })

  it('projectUpdateSchema applies defaults and only allows known categories', () => {
    expect(projectUpdateSchema.parse({ booking_id: ID })).toMatchObject({
      category: 'progress',
      photo_urls: [],
      is_public: true,
    })
    expect(ok(projectUpdateSchema, { booking_id: ID, category: 'gossip' })).toBe(false)
  })

  it('warrantyRequestSchema requires category and description; booking_id is optional', () => {
    expect(ok(warrantyRequestSchema, { issue_category: 'Other', description: 'Leak' })).toBe(true)
    expect(
      warrantyRequestSchema.parse({ issue_category: 'Other', description: 'Leak', booking_id: '' }).booking_id,
    ).toBeNull()
    expect(ok(warrantyRequestSchema, { issue_category: '', description: 'Leak' })).toBe(false)
    expect(ok(warrantyRequestSchema, { issue_category: 'Other', description: 'Leak', booking_id: 'b1' })).toBe(false)
  })
})

describe('lead, site-visit and service schemas', () => {
  it('leadUpdateSchema accepts known statuses and rejects an empty update', () => {
    expect(ok(leadUpdateSchema, { status: 'qualified', admin_notes: 'Called' })).toBe(true)
    expect(ok(leadUpdateSchema, { status: 'bribed' })).toBe(false)
    expect(ok(leadUpdateSchema, {})).toBe(false)
    expect(ok(leadUpdateSchema, { won_at: 'yesterday' })).toBe(false)
  })

  it('leadUpdateSchema drops fields it does not know', () => {
    const r = leadUpdateSchema.parse({ status: 'won', user_id: 'someone-else', mobile: '1' })
    expect(r).not.toHaveProperty('user_id')
    expect(r).not.toHaveProperty('mobile')
  })

  it('siteVisitSchema checks the date format and status', () => {
    expect(ok(siteVisitSchema, { request_id: ID, scheduled_date: '2026-12-01', status: 'scheduled' })).toBe(true)
    expect(siteVisitSchema.parse({ request_id: ID, scheduled_date: '' }).scheduled_date).toBeNull()
    expect(ok(siteVisitSchema, { request_id: ID, scheduled_date: '01/12/2026' })).toBe(false)
    expect(ok(siteVisitSchema, { request_id: ID, status: 'lost' })).toBe(false)
  })

  it('serviceUpdateSchema validates each field and the duration order', () => {
    expect(ok(serviceUpdateSchema, { is_active: false })).toBe(true)
    expect(ok(serviceUpdateSchema, { base_price: -1 })).toBe(false)
    expect(ok(serviceUpdateSchema, { category: 'Rocket Science' })).toBe(false)
    expect(ok(serviceUpdateSchema, { min_duration_hours: 5, max_duration_hours: 2 })).toBe(false)
    expect(ok(serviceUpdateSchema, {})).toBe(false)
  })
})
