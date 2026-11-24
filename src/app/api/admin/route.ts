import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/api-auth'
import { createRazorpayOrder } from '@/lib/razorpay'
import { sendNotification } from '@/lib/notifications'
import { formatCurrency, formatDate } from '@/lib/utils'
import { assignContractorSchema, completeMilestoneSchema, parseBody } from '@/lib/validations/api'

/**
 * POST /api/admin/assign-contractor
 * Admin assigns a contractor to a confirmed booking
 */
export async function POST(req: Request) {
  try {
    const auth = await requireAdminApi()
    if (!auth.ok) return auth.response
    const { admin: adminSupabase } = auth

    const parsed = await parseBody(req, assignContractorSchema)
    if (!parsed.ok) return parsed.response
    const { booking_id, contractor_id } = parsed.data

    // Update booking
    const { data: booking, error } = await adminSupabase
      .from('bookings')
      .update({ contractor_id, status: 'assigned' })
      .eq('id', booking_id)
      .select('*, service:services(name, category)')
      .single()

    if (error || !booking) {
      return NextResponse.json({ error: 'Failed to assign contractor' }, { status: 500 })
    }

    // Fetch homeowner and contractor details
    const [homeownerRes, contractorRes] = await Promise.all([
      adminSupabase.from('user_profiles').select('full_name, phone').eq('user_id', booking.homeowner_id).single(),
      adminSupabase.from('user_profiles').select('full_name, phone').eq('user_id', contractor_id).single(),
    ])

    const [homeownerAuthRes, contractorAuthRes] = await Promise.all([
      adminSupabase.auth.admin.getUserById(booking.homeowner_id),
      adminSupabase.auth.admin.getUserById(contractor_id),
    ])

    const homeownerName = homeownerRes.data?.full_name ?? 'Customer'
    const contractorName = contractorRes.data?.full_name ?? 'Contractor'
    const homeownerEmail = homeownerAuthRes.data.user?.email ?? ''
    const contractorEmail = contractorAuthRes.data.user?.email ?? ''

    const commonData = {
      booking_number: booking.booking_number,
      booking_id: booking.id,
      service_name: booking.service?.name ?? booking.service_category,
      scheduled_date: formatDate(booking.scheduled_date),
      scheduled_time: booking.scheduled_time,
      address: booking.address,
      contractor_name: contractorName,
    }

    // Notify homeowner
    sendNotification({
      event: 'booking_assigned',
      userId: booking.homeowner_id,
      bookingId: booking.id,
      data: { ...commonData, name: homeownerName, email: homeownerEmail },
      channels: ['email', 'sms'],
      email: homeownerEmail,
      phone: homeownerRes.data?.phone ?? '',
    }).catch(console.error)

    // Notify contractor
    sendNotification({
      event: 'booking_assigned',
      userId: contractor_id,
      bookingId: booking.id,
      data: { ...commonData, name: contractorName, email: contractorEmail, role: 'contractor' },
      channels: ['email', 'sms'],
      email: contractorEmail,
      phone: contractorRes.data?.phone ?? '',
    }).catch(console.error)

    return NextResponse.json({ success: true, booking })
  } catch (err) {
    console.error('[admin/assign-contractor]', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * PUT /api/admin (milestone-next)
 * Admin or contractor triggers next milestone payment request
 */
export async function PUT(req: Request) {
  try {
    // Both admin (MFA-verified) and contractor roles allowed here
    const { requireAuthApi } = await import('@/lib/api-auth')
    const auth = await requireAuthApi()
    if (!auth.ok) return auth.response
    const { userId, role, isAdmin, admin: adminSupabase } = auth

    // Admins only with an MFA-verified session; contractors only for their own jobs (checked below).
    if (!isAdmin && role !== 'contractor') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const parsed = await parseBody(req, completeMilestoneSchema)
    if (!parsed.ok) return parsed.response
    const { booking_id, milestone_number, notes } = parsed.data

    // Fetch booking first to verify permissions
    const { data: booking } = await adminSupabase
      .from('bookings')
      .select('*, service:services(name)')
      .eq('id', booking_id)
      .single()

    if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })

    // If contractor, verify they are assigned to this booking
    if (role === 'contractor' && booking.contractor_id !== userId) {
      return NextResponse.json({ error: 'Forbidden. You are not assigned to this booking.' }, { status: 403 })
    }

    // Load the STORED milestone first. Its amount is what gets charged: never recalculate it from the
    // total (a quotation may set its own split; older projects were created with 20/40/40).
    const { data: milestone } = await adminSupabase
      .from('milestones')
      .select('*')
      .eq('booking_id', booking_id)
      .eq('milestone_number', milestone_number)
      .maybeSingle()

    if (!milestone) return NextResponse.json({ error: 'Milestone not found' }, { status: 404 })

    const milestoneAmount = Number(milestone.amount)
    if (
      milestone.amount === null ||
      milestone.amount === undefined ||
      !Number.isFinite(milestoneAmount) ||
      milestoneAmount <= 0
    ) {
      console.error('[admin/milestone-next] milestone has no stored amount', booking_id, milestone_number)
      return NextResponse.json(
        {
          error: `Milestone ${milestone_number} has no stored amount, so no payment can be requested. Nothing was changed. Please fix the project's milestones first.`,
        },
        { status: 422 },
      )
    }

    // Mark milestone as completed
    const { error: completeErr } = await adminSupabase
      .from('milestones')
      .update({ status: 'completed', completed_at: new Date().toISOString(), notes: notes ?? null })
      .eq('id', milestone.id)
    if (completeErr) {
      console.error('[admin/milestone-next] could not mark milestone completed', completeErr.code)
      return NextResponse.json({ error: 'Could not update the milestone. Please try again.' }, { status: 500 })
    }

    // Create Razorpay order for this milestone payment (stored amount)
    const paymentType = `milestone_${milestone_number}` as 'milestone_1' | 'milestone_2' | 'milestone_3'

    const rzpOrder = await createRazorpayOrder({
      amount: milestoneAmount,
      receipt: `${booking_id}:milestone_${milestone_number}`,
      notes: { booking_id, milestone_number: String(milestone_number), payment_type: paymentType },
    })

    await adminSupabase.from('payments').insert({
      booking_id,
      milestone_id: milestone.id,
      razorpay_order_id: rzpOrder.id,
      amount: milestoneAmount,
      currency: 'INR',
      status: 'created',
      payment_type: paymentType,
    })

    // Notify homeowner payment is due
    const [homeownerRes, homeownerAuthRes] = await Promise.all([
      adminSupabase.from('user_profiles').select('full_name, phone').eq('user_id', booking.homeowner_id).single(),
      adminSupabase.auth.admin.getUserById(booking.homeowner_id),
    ])

    sendNotification({
      event: 'milestone_payment_due',
      userId: booking.homeowner_id,
      bookingId: booking_id,
      data: {
        name: homeownerRes.data?.full_name ?? 'Customer',
        email: homeownerAuthRes.data.user?.email ?? '',
        booking_number: booking.booking_number,
        booking_id,
        milestone_number: String(milestone_number),
        milestone_title: milestone.title,
        amount: formatCurrency(milestoneAmount),
      },
      channels: ['email', 'sms'],
      email: homeownerAuthRes.data.user?.email,
      phone: homeownerRes.data?.phone ?? '',
    }).catch(console.error)

    return NextResponse.json({
      success: true,
      razorpay: {
        order_id: rzpOrder.id,
        amount: milestoneAmount * 100,
        currency: 'INR',
        key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      },
    })
  } catch (err) {
    console.error('[admin/milestone-next]', err instanceof Error ? err.message : 'unknown')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
