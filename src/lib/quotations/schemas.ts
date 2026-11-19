import { z } from 'zod'

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)

export const quotationLineItemSchema = z.object({
  category: z.string().trim().max(100).default(''),
  description: z.string().trim().max(1000).default(''),
  qty: z.number().finite().min(0).max(10_000_000),
  unit: z.string().trim().max(20).default(''),
  rate: z.number().finite().min(0).max(100_000_000),
})

export const quotationStageSchema = z.object({
  milestone: z.string().trim().min(1, 'Every payment stage needs a name').max(120),
  percentage: z.number().finite().gt(0, 'Every payment stage needs a percentage above 0').max(100),
  description: z.preprocess(emptyToNull, z.string().trim().max(300).nullish()),
})

/**
 * Body of POST /api/quotations. Money fields the browser may also send (`amount` per line,
 * `subtotal`, `gst_amount`, `total_amount`, schedule `amount`s) are not part of the schema,
 * so they are stripped; the route recomputes them with computeQuotationTotals().
 */
export const createQuotationSchema = z.object({
  request_id: z.preprocess(emptyToNull, z.string().uuid().nullish()),
  customer_name: z.string().trim().min(1, 'Customer name is required').max(200),
  customer_mobile: z
    .string()
    .transform((v) => v.replace(/[\s()-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{10,13}$/, 'Enter a valid mobile number')),
  customer_email: z.preprocess(emptyToNull, z.string().trim().email().max(200).nullish()),
  project_address: z.string().trim().min(1, 'Project address is required').max(500),
  project_title: z.string().trim().min(1, 'Project title is required').max(200),
  project_scope: z.preprocess(emptyToNull, z.string().trim().max(5000).nullish()),
  project_area_sqft: z.number().finite().positive().max(1_000_000).nullish(),
  line_items: z.array(quotationLineItemSchema).min(1, 'Add at least one line item').max(200),
  gst_rate: z.number().finite().min(0).max(28),
  discount_amount: z.number().finite().min(0).default(0),
  payment_schedule: z.array(quotationStageSchema).max(10),
  validity_days: z.number().int().min(1).max(365).default(30),
  terms_and_conditions: z.preprocess(emptyToNull, z.string().max(10_000).nullish()),
  notes: z.preprocess(emptyToNull, z.string().max(5000).nullish()),
  status: z.enum(['draft', 'sent']).default('draft'),
})

export type CreateQuotationInput = z.infer<typeof createQuotationSchema>
