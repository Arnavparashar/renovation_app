import { describe, expect, it } from 'vitest'
import { computeQuotationTotals, lineAmount, priceLines, stageAmounts } from './totals'

const stages = [
  { milestone: 'Advance Payment', percentage: 30, description: 'On acceptance' },
  { milestone: 'Work in Progress', percentage: 40, description: 'Mid-project' },
  { milestone: 'Completion & Handover', percentage: 30, description: 'On completion' },
]

describe('lineAmount', () => {
  it('is qty × rate in whole rupees', () => {
    expect(lineAmount(120, 85)).toBe(10200)
    expect(lineAmount(10.5, 99.9)).toBe(1049) // 1048.95 → 1049
    expect(lineAmount(0, 500)).toBe(0)
  })
})

describe('priceLines', () => {
  it('sums lines, adds GST on the subtotal and subtracts the discount', () => {
    const r = priceLines(
      [
        { qty: 1000, rate: 150 },
        { qty: 1, rate: 25000 },
      ],
      18,
      5000,
    )
    expect(r.lineItems.map((l) => l.amount)).toEqual([150000, 25000])
    expect(r.subtotal).toBe(175000)
    expect(r.gstAmount).toBe(31500)
    expect(r.totalAmount).toBe(201500)
  })

  it('rounds GST to whole rupees', () => {
    expect(priceLines([{ qty: 1, rate: 333 }], 18, 0).gstAmount).toBe(60) // 59.94
  })
})

describe('stageAmounts', () => {
  it('splits the total by percentage, rounded to paise, and always adds up to the total', () => {
    const a = stageAmounts(100001, stages)!
    expect(a).toEqual([30000.3, 40000.4, 30000.3])
    expect(a.reduce((s, n) => s + n, 0)).toBeCloseTo(100001, 2)
  })

  it('returns null when the percentages are not exactly 100', () => {
    expect(stageAmounts(1000, [{ percentage: 50 }, { percentage: 40 }])).toBeNull()
    expect(stageAmounts(1000, [])).toBeNull()
  })
})

describe('computeQuotationTotals', () => {
  it('ignores any amounts passed in and recomputes everything', () => {
    const r = computeQuotationTotals({
      lineItems: [{ qty: 10, rate: 100, amount: 999999 } as { qty: number; rate: number }],
      gstRate: 18,
      discountAmount: 0,
      paymentSchedule: stages.map((s) => ({ ...s, amount: 1 })),
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.lineItems[0].amount).toBe(1000)
    expect(r.value.totalAmount).toBe(1180)
    expect(r.value.paymentSchedule.map((s) => s.amount)).toEqual([354, 472, 354])
  })

  it('rejects a discount larger than subtotal + GST', () => {
    const r = computeQuotationTotals({
      lineItems: [{ qty: 1, rate: 100 }],
      gstRate: 18,
      discountAmount: 200,
      paymentSchedule: stages,
    })
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/discount/i) })
  })

  it('rejects a schedule that does not add up to 100%', () => {
    const r = computeQuotationTotals({
      lineItems: [{ qty: 1, rate: 100 }],
      gstRate: 18,
      discountAmount: 0,
      paymentSchedule: [{ milestone: 'Only', percentage: 90 }],
    })
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/90%.*100%/) })
  })

  it('allows an empty schedule (accept then uses the standard split)', () => {
    const r = computeQuotationTotals({
      lineItems: [{ qty: 1, rate: 100 }],
      gstRate: 0,
      discountAmount: 0,
      paymentSchedule: [],
    })
    expect(r.ok && r.value.paymentSchedule).toEqual([])
  })
})
