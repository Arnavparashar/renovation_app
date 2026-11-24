/**
 * Allowed status changes for quotations and bookings made through the API (T2.9,
 * SECURITY-AUDIT S-03). Each entry maps a NEW status to the CURRENT statuses it may be set from.
 * Routes apply the change as one conditional UPDATE (`.in('status', from)`), so a stale or
 * concurrent request can't move a record that has already moved on.
 *
 * Accepting a quotation is deliberately absent: it creates the project and its milestones, so it
 * only happens through POST /api/quotations/[id]/accept.
 */

export type QuotationStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'revision_requested' | 'expired'

/** What the homeowner who owns the quotation may do. */
export const CUSTOMER_QUOTATION_TRANSITIONS: Readonly<Partial<Record<QuotationStatus, readonly QuotationStatus[]>>> = {
  rejected: ['sent', 'viewed'],
  revision_requested: ['sent', 'viewed'],
}

/** What an MFA-verified admin may do. */
export const ADMIN_QUOTATION_TRANSITIONS: Readonly<Partial<Record<QuotationStatus, readonly QuotationStatus[]>>> = {
  sent: ['draft', 'revision_requested'],
  // e.g. the customer declined by phone
  rejected: ['sent', 'viewed', 'revision_requested'],
}

export type BookingStatus =
  'pending' | 'payment_pending' | 'confirmed' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'refunded'

/** What the assigned contractor may do with a job. Project bookings are never completed by the contractor. */
export const CONTRACTOR_BOOKING_TRANSITIONS: Readonly<Partial<Record<BookingStatus, readonly BookingStatus[]>>> = {
  in_progress: ['assigned'],
  completed: ['in_progress'],
}

/** Current statuses `to` may be set from, or null when the change isn't allowed at all. */
export function allowedFrom<S extends string>(
  table: Readonly<Partial<Record<S, readonly S[]>>>,
  to: S,
): readonly S[] | null {
  const from = table[to]
  return from && from.length > 0 ? from : null
}
