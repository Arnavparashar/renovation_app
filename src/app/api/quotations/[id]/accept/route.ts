import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { buildMilestoneRows } from '@/lib/quotations/milestones'

/**
 * POST /api/quotations/[id]/accept
 *
 * Called when a homeowner accepts a quotation. Steps, in order:
 * 1. Build the milestone rows from the quotation's payment schedule (or the standard 30/40/30 split if
 *    it has none). An incomplete schedule is rejected (422) before anything is written.
 * 2. Claim the quotation: mark it accepted ONLY if it is still 'sent' or 'viewed'. If another request
 *    got there first, return 409. This prevents duplicate projects from a double click.
 * 3. Create the booking (the project). On failure: restore the quotation, return 500.
 * 4. Create the milestones. On failure: delete the booking, restore the quotation, return 500.
 *    No project is ever left without milestones.
 * 5. Mark the lead 'won'. A failure here is logged, not fatal: the project and its payments are correct.
 *
 * These are separate calls, not one database transaction; a crash mid-way could still leave partial
 * state. Making this atomic with a database function is tracked as BUILD-PLAN T2.1a.
 *
 * Returns { booking_id } so the client can redirect to the advance payment page.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: quotationId } = await params

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Fetch quotation — RLS: customer can only see their own
  const { data: q, error: qErr } = await supabase.from('quotations').select('*').eq('id', quotationId).single()

  if (qErr || !q) return NextResponse.json({ error: 'Quotation not found' }, { status: 404 })
  if (!['sent', 'viewed'].includes(q.status)) {
    return NextResponse.json({ error: `Cannot accept a quotation with status "${q.status}"` }, { status: 400 })
  }

  // 1. Milestones first, so a bad schedule is rejected before anything changes.
  const plan = buildMilestoneRows(q.total_amount, q.payment_schedule)
  if (!plan.ok) {
    return NextResponse.json(
      { error: `${plan.error} Nothing was changed. Please contact HomeServe to re-issue the quotation.` },
      { status: 422 },
    )
  }

  const admin = createAdminClient()
  const now = new Date().toISOString()

  // 2. Claim: only one request can move the quotation out of 'sent'/'viewed'.
  const { data: claimed, error: claimErr } = await admin
    .from('quotations')
    .update({ status: 'accepted', accepted_at: now })
    .eq('id', quotationId)
    .in('status', ['sent', 'viewed'])
    .select('id')
  if (claimErr) {
    console.error('[quotations/accept] claim failed', claimErr.code)
    return NextResponse.json({ error: 'Could not accept the quotation. Please try again.' }, { status: 500 })
  }
  if (!claimed || claimed.length === 0) {
    return NextResponse.json({ error: 'This quotation has already been accepted or changed.' }, { status: 409 })
  }

  const restoreQuotation = async () => {
    const { error } = await admin
      .from('quotations')
      .update({ status: q.status, accepted_at: q.accepted_at ?? null })
      .eq('id', quotationId)
    if (error) console.error('[quotations/accept] CLEANUP FAILED: quotation not restored', quotationId, error.code)
  }

  // 3. Create booking record
  const bookingNumber =
    'HSP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000)

  const { data: booking, error: bookingErr } = await admin
    .from('bookings')
    .insert({
      booking_number: bookingNumber,
      homeowner_id: user.id,
      service_id: null, // renovation — no catalogue entry
      service_category: 'Civil Work' as const, // required enum, use closest match
      booking_type: 'project',
      status: 'payment_pending',
      description: q.project_scope ?? q.project_title,
      address: q.project_address,
      city: q.project_address?.split(',').pop()?.trim() ?? 'Delhi',
      scheduled_date: new Date().toISOString().slice(0, 10),
      scheduled_time: '09:00',
      total_amount: q.total_amount,
      paid_amount: 0,
      request_id: q.request_id ?? null,
      quotation_id: quotationId,
      project_title: q.project_title,
      area_sqft: q.project_area_sqft ?? null,
    })
    .select('id')
    .single()

  if (bookingErr || !booking) {
    console.error('[quotations/accept] booking insert failed', bookingErr?.code, bookingErr?.hint)
    await restoreQuotation()
    return NextResponse.json(
      { error: 'Could not create the project. Nothing was changed. Please try again.' },
      { status: 500 },
    )
  }

  // 4. Create milestones
  const { error: msErr } = await admin
    .from('milestones')
    .insert(plan.rows.map((r) => ({ ...r, booking_id: booking.id })))

  if (msErr) {
    console.error('[quotations/accept] milestone insert failed', msErr.code, msErr.hint)
    // milestones.booking_id is ON DELETE CASCADE, so this also removes any partially inserted rows.
    const { error: delErr } = await admin.from('bookings').delete().eq('id', booking.id)
    if (delErr) console.error('[quotations/accept] CLEANUP FAILED: booking not deleted', booking.id, delErr.code)
    await restoreQuotation()
    return NextResponse.json(
      { error: "Could not set up the project's payment milestones. Nothing was changed. Please try again." },
      { status: 500 },
    )
  }

  // 5. Flip lead to won (not fatal)
  if (q.request_id) {
    const { error: leadErr } = await admin
      .from('renovation_requests')
      .update({ status: 'won', won_at: now })
      .eq('id', q.request_id)
    if (leadErr) console.error('[quotations/accept] lead not marked won', q.request_id, leadErr.code)
  }

  return NextResponse.json({ booking_id: booking.id })
}
