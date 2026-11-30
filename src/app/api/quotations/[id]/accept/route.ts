import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest } from '@/lib/supabase/request-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildMilestoneRows } from '@/lib/quotations/milestones'

/**
 * POST /api/quotations/[id]/accept
 *
 * Called when a homeowner accepts a quotation. Steps, in order:
 * 1. Load the quotation under the customer's own session (RLS: only their own) and check it is open.
 * 2. Build the milestone rows from the quotation's payment schedule (or the standard 30/40/30 split if
 *    it has none). An incomplete schedule is rejected (422) before anything is written.
 * 3. Call the database function accept_quotation (migration 038), which in ONE transaction claims the
 *    quotation (only if still 'sent'/'viewed'), creates the booking and its milestones and marks the
 *    lead won. Already claimed (double click) → 409. Any other failure → 500, and nothing was changed.
 *
 * Returns { booking_id } so the client can redirect to the advance payment page.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: quotationId } = await params

  const auth = await authenticateRequest()
  if (auth.kind !== 'user') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // User-scoped client (cookie session or verified bearer token): RLS applies.
  const { user, supabase } = auth

  // Fetch quotation — RLS: customer can only see their own
  const { data: q, error: qErr } = await supabase.from('quotations').select('*').eq('id', quotationId).single()

  if (qErr || !q) return NextResponse.json({ error: 'Quotation not found' }, { status: 404 })
  if (!['sent', 'viewed'].includes(q.status)) {
    return NextResponse.json({ error: `Cannot accept a quotation with status "${q.status}"` }, { status: 400 })
  }

  // 2. Milestones first, so a bad schedule is rejected before anything changes.
  const plan = buildMilestoneRows(q.total_amount, q.payment_schedule)
  if (!plan.ok) {
    return NextResponse.json(
      { error: `${plan.error} Nothing was changed. Please contact Renozo to re-issue the quotation.` },
      { status: 422 },
    )
  }

  // 3. Everything else in ONE database transaction (migration 038, accept_quotation): claim the quotation, create the
  // booking from the quotation's stored values, create the milestones, mark the lead won. Any failure
  // rolls back every step, so there is never partial state.
  const bookingNumber =
    'HSP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000)
  const admin = createAdminClient()
  const { data: bookingId, error: rpcErr } = await admin.rpc('accept_quotation', {
    p_quotation_id: quotationId,
    p_homeowner_id: user.id,
    p_booking_number: bookingNumber,
    p_city: q.project_address?.split(',').pop()?.trim() ?? 'Delhi',
    p_milestones: plan.rows,
  })

  if (rpcErr?.code === 'HS409') {
    return NextResponse.json({ error: 'This quotation has already been accepted or changed.' }, { status: 409 })
  }
  if (rpcErr || !bookingId) {
    console.error('[quotations/accept] accept_quotation failed', rpcErr?.code, rpcErr?.hint)
    return NextResponse.json(
      { error: 'Could not accept the quotation. Nothing was changed. Please try again.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ booking_id: bookingId })
}
