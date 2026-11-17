import { DEFAULT_PAYMENT_SPLIT, splitAmounts } from '@/lib/payments/split'

/** One entry of `quotations.payment_schedule` (JSONB, written by the admin quotation builder). */
export interface ScheduleItem {
  milestone?: unknown
  percentage?: unknown
  amount?: unknown
  description?: unknown
}

/** A `milestones` row for a new project, without `booking_id` (added once the booking exists). */
export interface MilestoneDraft {
  milestone_number: number
  title: string
  description: string | null
  amount: number
  percentage: number
  status: 'pending'
  notes: string | null
}

export type BuildResult = { ok: true; rows: MilestoneDraft[] } | { ok: false; error: string }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Milestone rows for an accepted quotation.
 *
 * - Quotation has a payment schedule → one milestone per item, using the item's STORED amount and
 *   percentage exactly. If any item lacks a usable amount or percentage the result is an error.
 *   Amounts are never recalculated.
 * - Quotation has no schedule → the standard split (DEFAULT_PAYMENT_SPLIT, 30/40/30) of the total.
 */
export function buildMilestoneRows(totalAmount: unknown, schedule: unknown): BuildResult {
  const items = Array.isArray(schedule) ? (schedule as ScheduleItem[]) : []

  if (items.length > 0) {
    const rows: MilestoneDraft[] = []
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx] ?? {}
      const n = idx + 1
      const amount = typeof item.amount === 'string' ? Number(item.amount) : item.amount
      const percentage = typeof item.percentage === 'string' ? Number(item.percentage) : item.percentage
      if (!isNum(amount) || amount < 0) {
        return { ok: false, error: `Payment milestone ${n} in this quotation has no valid amount.` }
      }
      if (!isNum(percentage) || percentage <= 0) {
        return { ok: false, error: `Payment milestone ${n} in this quotation has no valid percentage.` }
      }
      const title =
        typeof item.milestone === 'string' && item.milestone.trim() ? item.milestone.trim() : `Milestone ${n}`
      const description = typeof item.description === 'string' && item.description.trim() ? item.description : null
      rows.push({ milestone_number: n, title, description, amount, percentage, status: 'pending', notes: description })
    }
    return { ok: true, rows }
  }

  const total = typeof totalAmount === 'string' ? Number(totalAmount) : totalAmount
  if (!isNum(total) || total <= 0) {
    return { ok: false, error: 'This quotation has no payment schedule and no valid total amount.' }
  }
  const amounts = splitAmounts(total, DEFAULT_PAYMENT_SPLIT)
  return {
    ok: true,
    rows: DEFAULT_PAYMENT_SPLIT.map((s, i) => ({
      milestone_number: i + 1,
      title: s.name,
      description: s.description,
      amount: amounts[i],
      percentage: s.percentage,
      status: 'pending' as const,
      notes: s.description,
    })),
  }
}
