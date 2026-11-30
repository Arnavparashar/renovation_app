/**
 * Referral-agent rules (migration 040, specs/MOBILE-PRD.md, BUILD-PLAN T8.4).
 * Commission: a fixed amount per referred lead, set by an admin per deal. The owner's guide range is
 * ₹5,000–10,000 (Q-M10): outside it the admin gets a WARNING, the database does not block it.
 */
import { z } from 'zod'

export const COMMISSION_GUIDE = { min: 5000, max: 10000 } as const
/** Sanity ceiling for a single fixed commission (typo guard), far above the guide range. */
export const COMMISSION_MAX = 100000

export const COMMISSION_STATUSES = ['pending', 'approved', 'paid', 'cancelled'] as const
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number]

/**
 * Allowed status moves. `paid` is final (money left the business). A cancelled commission can be
 * reopened to pending; an approved one can go back to pending (e.g. the deal is being revised).
 */
export const COMMISSION_TRANSITIONS: Record<CommissionStatus, readonly CommissionStatus[]> = {
  pending: ['approved', 'cancelled'],
  approved: ['paid', 'cancelled', 'pending'],
  paid: [],
  cancelled: ['pending'],
}

export function canMoveCommission(from: CommissionStatus, to: CommissionStatus): boolean {
  return from === to || COMMISSION_TRANSITIONS[from].includes(to)
}

/** Shown to the admin when an amount is outside the guide range; null when inside it. */
export function commissionAmountWarning(amount: number): string | null {
  if (!Number.isFinite(amount)) return null
  if (amount < COMMISSION_GUIDE.min || amount > COMMISSION_GUIDE.max) {
    return `₹${amount.toLocaleString('en-IN')} is outside the usual ₹5,000–10,000 per client. Check it before saving.`
  }
  return null
}

/** Timestamp columns to set when a commission moves to `to` (only when the status changes). */
export function statusTimestamps(
  from: CommissionStatus,
  to: CommissionStatus,
  nowIso: string,
): Partial<Record<'approved_at' | 'paid_at' | 'cancelled_at', string | null>> {
  if (from === to) return {}
  switch (to) {
    case 'approved':
      return { approved_at: nowIso, cancelled_at: null }
    case 'paid':
      return { paid_at: nowIso }
    case 'cancelled':
      return { cancelled_at: nowIso }
    case 'pending':
      return { approved_at: null, cancelled_at: null }
  }
}

const amount = z.number().int('Whole rupees only').positive().max(COMMISSION_MAX)
const notes = z.string().trim().max(2000).nullish()

export const createCommissionSchema = z
  .object({ renovation_request_id: z.string().uuid(), amount, admin_notes: notes })
  .strict()

export const updateCommissionSchema = z
  .object({ amount: amount.optional(), status: z.enum(COMMISSION_STATUSES).optional(), admin_notes: notes })
  .strict()
  .refine((v) => v.amount !== undefined || v.status !== undefined || v.admin_notes !== undefined, {
    message: 'Nothing to change',
  })

export const agentApplicationDecisionSchema = z
  .object({ approve: z.boolean(), reason: z.string().trim().max(1000).nullish() })
  .strict()
