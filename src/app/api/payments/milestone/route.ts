import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest } from '@/lib/supabase/request-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { createRazorpayOrder } from '@/lib/razorpay'
import { milestonePaymentSchema, parseBody } from '@/lib/validations/api'

// POST /api/payments/milestone
// Homeowner initiates payment for a specific milestone
export async function POST(request: NextRequest) {
  const auth = await authenticateRequest()
  const user = auth.kind === 'user' ? auth.user : null
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = await parseBody(request, milestonePaymentSchema)
  if (!parsed.ok) return parsed.response
  const { booking_id, milestone_number } = parsed.data

  const adminSupabase = createAdminClient()

  // Fetch booking — must belong to this homeowner
  const { data: booking, error: bookingError } = await adminSupabase
    .from('bookings')
    .select('id, homeowner_id, total_amount, paid_amount, booking_type, status')
    .eq('id', booking_id)
    .eq('homeowner_id', user.id)
    .single()

  if (bookingError || !booking) {
    return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
  }

  if (booking.booking_type !== 'project') {
    return NextResponse.json({ error: 'Milestone payments only apply to project bookings' }, { status: 400 })
  }

  if (booking.status === 'cancelled' || booking.status === 'refunded') {
    return NextResponse.json({ error: 'This project is closed, so no payment can be taken.' }, { status: 409 })
  }

  // Fetch the specific milestone
  const { data: milestone, error: msError } = await adminSupabase
    .from('milestones')
    .select('*')
    .eq('booking_id', booking_id)
    .eq('milestone_number', milestone_number)
    .single()

  if (msError || !milestone) {
    return NextResponse.json({ error: 'Milestone not found' }, { status: 404 })
  }

  if (milestone.status !== 'completed') {
    return NextResponse.json(
      { error: 'Milestone must be marked completed by the contractor before payment' },
      { status: 400 },
    )
  }

  // Check not already paid
  const { data: existingPayment } = await adminSupabase
    .from('payments')
    .select('id, status')
    .eq('booking_id', booking_id)
    .eq('payment_type', `milestone_${milestone_number}`)
    .single()

  if (existingPayment?.status === 'captured') {
    return NextResponse.json({ error: 'This milestone has already been paid' }, { status: 400 })
  }

  // Charge the STORED milestone amount; never recalculate (billing rule, see T2.1).
  const amount = Number(milestone.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    console.error('[payments/milestone] stored amount missing or invalid', milestone.id)
    return NextResponse.json(
      { error: 'This milestone has no valid amount on record. Please contact Renozo.' },
      { status: 422 },
    )
  }
  const amountPaise = Math.round(amount * 100)

  let order: { id: string }
  try {
    order = await createRazorpayOrder({
      amount,
      currency: 'INR',
      receipt: `milestone_${booking.id}_${milestone_number}`,
    })
  } catch (err) {
    console.error('[payments/milestone] order', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 502 })
  }

  // Record the order so the payment can be matched when Razorpay confirms it.
  const { error: upsertError } = await adminSupabase.from('payments').upsert(
    {
      booking_id: booking_id,
      milestone_id: milestone.id,
      razorpay_order_id: order.id,
      amount,
      currency: 'INR',
      status: 'created',
      payment_type: `milestone_${milestone_number}`,
    },
    { onConflict: 'booking_id,payment_type' },
  )
  if (upsertError) {
    console.error('[payments/milestone] payment record', upsertError.code, upsertError.hint)
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    razorpay: {
      order_id: order.id,
      amount: amountPaise,
      currency: 'INR',
    },
  })
}
