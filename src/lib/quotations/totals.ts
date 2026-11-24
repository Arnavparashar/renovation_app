import { splitAmounts } from '@/lib/payments/split'

/**
 * Quotation arithmetic, shared by the admin quotation builder (live preview) and
 * POST /api/quotations (the stored values). The server always recomputes; totals sent by
 * the browser are never trusted.
 *
 * Rounding (unchanged from the original builder): line amounts and GST are whole rupees.
 * Payment-stage amounts use splitAmounts(): rounded to paise, remainder on the last stage,
 * so the stages always add up to the total exactly.
 */

export interface LineInput {
  qty: number
  rate: number
}

export interface StageInput {
  milestone: string
  percentage: number
  description?: string | null
}

export interface TotalsInput<L extends LineInput, S extends StageInput> {
  lineItems: L[]
  gstRate: number
  discountAmount: number
  paymentSchedule: S[]
}

export interface Totals<L extends LineInput, S extends StageInput> {
  lineItems: Array<L & { amount: number }>
  subtotal: number
  gstAmount: number
  totalAmount: number
  paymentSchedule: Array<S & { amount: number }>
}

export type TotalsResult<L extends LineInput, S extends StageInput> =
  { ok: true; value: Totals<L, S> } | { ok: false; error: string }

/** Amount of one line item, in whole rupees. */
export const lineAmount = (qty: number, rate: number): number => Math.round(Number(qty) * Number(rate))

/** Sum of the schedule's percentages. */
export const schedulePercentTotal = (schedule: readonly { percentage: number }[]): number =>
  schedule.reduce((s, i) => s + Number(i.percentage || 0), 0)

/** Line amounts, subtotal, GST and total (no validation). Used for the builder's live preview. */
export function priceLines<L extends LineInput>(lineItems: L[], gstRate: number, discountAmount: number) {
  const items = lineItems.map((item) => ({ ...item, amount: lineAmount(item.qty, item.rate) }))
  const subtotal = items.reduce((s, item) => s + item.amount, 0)
  const gstAmount = Math.round((subtotal * gstRate) / 100)
  return { lineItems: items, subtotal, gstAmount, totalAmount: subtotal + gstAmount - discountAmount }
}

/** Stage amounts for a total, or null when the percentages don't add up to exactly 100. */
export function stageAmounts(totalAmount: number, schedule: readonly { percentage: number }[]): number[] | null {
  if (schedule.length === 0 || Math.abs(schedulePercentTotal(schedule) - 100) > 1e-9 || totalAmount < 0) return null
  return splitAmounts(
    totalAmount,
    schedule.map((s) => ({ name: '', percentage: Number(s.percentage), description: '' })),
  )
}

export function computeQuotationTotals<L extends LineInput, S extends StageInput>(
  input: TotalsInput<L, S>,
): TotalsResult<L, S> {
  const { lineItems, subtotal, gstAmount, totalAmount } = priceLines(
    input.lineItems,
    input.gstRate,
    input.discountAmount,
  )

  if (totalAmount < 0) {
    return { ok: false, error: 'The discount is larger than the subtotal plus GST.' }
  }

  if (input.paymentSchedule.length === 0) {
    return { ok: true, value: { lineItems, subtotal, gstAmount, totalAmount, paymentSchedule: [] } }
  }

  const amounts = stageAmounts(totalAmount, input.paymentSchedule)
  if (!amounts) {
    const pct = schedulePercentTotal(input.paymentSchedule)
    return { ok: false, error: `The payment schedule adds up to ${pct}%, it must be exactly 100%.` }
  }
  const paymentSchedule = input.paymentSchedule.map((s, i) => ({ ...s, amount: amounts[i] }))

  return { ok: true, value: { lineItems, subtotal, gstAmount, totalAmount, paymentSchedule } }
}
