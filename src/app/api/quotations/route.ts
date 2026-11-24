import { NextRequest, NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/api-auth'
import { createQuotationSchema } from '@/lib/quotations/schemas'
import { computeQuotationTotals } from '@/lib/quotations/totals'

/**
 * POST /api/quotations (admin): create a quotation.
 * Line amounts, subtotal, GST, total and payment-stage amounts are computed here from the line
 * items, GST rate, discount and stage percentages. Any totals the browser sends are ignored.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { userId, admin: supabase } = auth

  const parsed = createQuotationSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return NextResponse.json(
      { error: first?.message ?? 'Invalid request', issues: parsed.error.issues },
      { status: 400 },
    )
  }
  const body = parsed.data

  const totals = computeQuotationTotals({
    lineItems: body.line_items,
    gstRate: body.gst_rate,
    discountAmount: body.discount_amount,
    paymentSchedule: body.payment_schedule,
  })
  if (!totals.ok) return NextResponse.json({ error: totals.error }, { status: 400 })
  const t = totals.value

  const { data, error } = await supabase
    .from('quotations')
    .insert({
      request_id: body.request_id ?? null,
      customer_name: body.customer_name,
      customer_mobile: body.customer_mobile,
      customer_email: body.customer_email ?? null,
      project_address: body.project_address,
      project_title: body.project_title,
      project_scope: body.project_scope ?? null,
      project_area_sqft: body.project_area_sqft ?? null,
      line_items: t.lineItems,
      subtotal: t.subtotal,
      gst_rate: body.gst_rate,
      gst_amount: t.gstAmount,
      discount_amount: body.discount_amount,
      total_amount: t.totalAmount,
      payment_schedule: t.paymentSchedule,
      validity_days: body.validity_days,
      terms_and_conditions: body.terms_and_conditions ?? null,
      notes: body.notes ?? null,
      status: body.status,
      created_by: userId,
      sent_at: body.status === 'sent' ? new Date().toISOString() : null,
    })
    .select()
    .single()

  if (error) {
    console.error('[quotations/create]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not create the quotation' }, { status: 500 })
  }

  // Update the renovation_request status if linked
  if (body.request_id && body.status === 'sent') {
    const { error: leadErr } = await supabase
      .from('renovation_requests')
      .update({ status: 'quote_sent' })
      .eq('id', body.request_id)
    if (leadErr) console.error('[quotations/create] lead status', leadErr.code)
  }

  return NextResponse.json({ quotation: data })
}
