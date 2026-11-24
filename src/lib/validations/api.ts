/**
 * Request-body schemas for API routes (T2.3) and a helper that parses a JSON body with one.
 * Enum values mirror the Postgres enums in supabase/migrations/ (lead_status, site_visit_status,
 * update_category, price_unit, service_category).
 */
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { SERVICE_CATEGORIES } from '@/types'

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: NextResponse }

/** Parse `req`'s JSON body with `schema`. Invalid JSON or invalid fields → 400 with the first message. */
export async function parseBody<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<Parsed<z.output<S>>> {
  const raw = await req.json().catch(() => undefined)
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const message = raw === undefined ? 'Request body must be JSON' : (first?.message ?? 'Invalid request')
    return { ok: false, response: NextResponse.json({ error: message, issues: parsed.error.issues }, { status: 400 }) }
  }
  return { ok: true, data: parsed.data }
}

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)
const optionalText = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullish())

export const uuid = z.string().uuid('Invalid id')
export const isUuid = (v: unknown): v is string => uuid.safeParse(v).success

const milestoneNumber = z.number().int().min(1).max(20)
const httpsUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((u) => u.startsWith('https://'), 'Links must start with https://')

// ── Payments ────────────────────────────────────────────────────────────────

/** Fields Razorpay Checkout returns after a successful payment. */
export const razorpayConfirmSchema = z.object({
  razorpay_order_id: z.string().trim().min(1).max(100),
  razorpay_payment_id: z.string().trim().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid payment signature'),
})

export const milestonePaymentSchema = z.object({
  booking_id: uuid,
  milestone_number: milestoneNumber,
})

// ── Admin: bookings and milestones (/api/admin) ────────────────────────────

/** Defined once in ./index (shared with the admin UI). */
export { assignContractorSchema } from './index'

export const completeMilestoneSchema = z.object({
  booking_id: uuid,
  milestone_number: milestoneNumber,
  notes: optionalText(2000),
})

// ── Projects ────────────────────────────────────────────────────────────────

export const projectMessageSchema = z
  .object({
    booking_id: uuid,
    body: optionalText(5000),
    attachment_urls: z.array(httpsUrl).max(10).default([]),
  })
  .refine((m) => Boolean(m.body) || m.attachment_urls.length > 0, {
    message: 'Message body or attachment required',
  })

export const UPDATE_CATEGORIES = ['before', 'progress', 'milestone', 'completion', 'general'] as const

export const projectUpdateSchema = z.object({
  booking_id: uuid,
  category: z.enum(UPDATE_CATEGORIES).default('progress'),
  title: optionalText(200),
  description: optionalText(5000),
  photo_urls: z.array(httpsUrl).max(20).default([]),
  is_public: z.boolean().default(true),
})

export const warrantyRequestSchema = z.object({
  issue_category: z.string().trim().min(1, 'issue_category is required').max(100),
  description: z.string().trim().min(1, 'description is required').max(5000),
  preferred_visit_time: optionalText(100),
  booking_id: z.preprocess(emptyToNull, uuid.nullish()),
})

// ── Leads and site visits ───────────────────────────────────────────────────

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'site_visit_scheduled',
  'site_visit_completed',
  'quote_preparation',
  'quote_sent',
  'negotiation',
  'won',
  'lost',
] as const

const timestamp = z.preprocess(emptyToNull, z.string().datetime({ offset: true }).nullish())

export const leadUpdateSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    admin_notes: optionalText(5000),
    assigned_to: z.preprocess(emptyToNull, uuid.nullish()),
    contacted_at: timestamp,
    won_at: timestamp,
    lost_at: timestamp,
    lost_reason: optionalText(1000),
  })
  .refine((u) => Object.values(u).some((v) => v !== undefined), { message: 'Nothing to update' })

export const SITE_VISIT_STATUSES = ['requested', 'scheduled', 'completed', 'rescheduled', 'cancelled'] as const

export const siteVisitSchema = z.object({
  request_id: uuid,
  scheduled_date: z.preprocess(
    emptyToNull,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
      .nullish(),
  ),
  scheduled_time: optionalText(20),
  address: optionalText(500),
  status: z.enum(SITE_VISIT_STATUSES).default('scheduled'),
  site_notes: optionalText(5000),
})

// ── Services catalogue ──────────────────────────────────────────────────────

export const PRICE_UNITS = ['fixed', 'per_sqft', 'per_hour', 'per_unit'] as const

export const serviceUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    category: z.enum(SERVICE_CATEGORIES).optional(),
    description: z.string().max(2000).optional(),
    base_price: z.number().positive().optional(),
    price_unit: z.enum(PRICE_UNITS).optional(),
    min_duration_hours: z.number().int().positive().optional(),
    max_duration_hours: z.number().int().positive().optional(),
    is_active: z.boolean().optional(),
  })
  .refine((u) => Object.values(u).some((v) => v !== undefined), { message: 'Nothing to update' })
  .refine(
    (u) => u.min_duration_hours == null || u.max_duration_hours == null || u.min_duration_hours <= u.max_duration_hours,
    { message: 'Minimum duration cannot exceed maximum duration' },
  )

// ── Themes (anonymous saves) ────────────────────────────────────────────────

export const themeSaveSchema = z.object({ deviceId: uuid })

// ── Reviews moderation (Q14: public only after admin approval) ─────────────

export const reviewModerationSchema = z.object({ published: z.boolean() }).strict()
