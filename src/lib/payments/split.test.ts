import { describe, expect, it } from 'vitest'
import { DEFAULT_PAYMENT_SPLIT, milestoneLabel, projectLabel, splitAmounts, splitSummary } from './split'

describe('DEFAULT_PAYMENT_SPLIT', () => {
  it('is the owner-approved 30 / 40 / 30', () => {
    expect(DEFAULT_PAYMENT_SPLIT.map((s) => s.percentage)).toEqual([30, 40, 30])
  })

  it('keeps the quotation builder names', () => {
    expect(DEFAULT_PAYMENT_SPLIT.map((s) => s.name)).toEqual([
      'Advance Payment',
      'Work in Progress',
      'Completion & Handover',
    ])
  })

  it('cannot be mutated', () => {
    expect(Object.isFrozen(DEFAULT_PAYMENT_SPLIT)).toBe(true)
  })
})

describe('splitAmounts', () => {
  it('splits a round total 30 / 40 / 30', () => {
    expect(splitAmounts(100000)).toEqual([30000, 40000, 30000])
  })

  it.each([0, 1, 0.01, 0.05, 99.99, 333333.33, 1234567.89, 1000001])(
    'always adds up to the total exactly (%s)',
    (total) => {
      const parts = splitAmounts(total)
      const sumPaise = parts.reduce((a, p) => a + Math.round(p * 100), 0)
      expect(sumPaise).toBe(Math.round(total * 100))
      for (const p of parts) expect(Math.abs(p * 100 - Math.round(p * 100))).toBeLessThan(1e-6) // whole paise
    },
  )

  it('puts the rounding remainder on the last stage', () => {
    // 0.05 rupees = 5 paise: 30% -> 2 (1.5 rounded), 40% -> 2, last gets the remaining 1
    expect(splitAmounts(0.05)).toEqual([0.02, 0.02, 0.01])
  })

  it('works with a custom split', () => {
    expect(
      splitAmounts(1000, [
        { name: 'A', percentage: 50, description: '' },
        { name: 'B', percentage: 50, description: '' },
      ]),
    ).toEqual([500, 500])
  })

  it('rejects percentages that do not sum to 100', () => {
    expect(() =>
      splitAmounts(1000, [
        { name: 'A', percentage: 20, description: '' },
        { name: 'B', percentage: 40, description: '' },
      ]),
    ).toThrow(/sum to 60/)
  })

  it('rejects invalid totals and empty splits', () => {
    expect(() => splitAmounts(-1)).toThrow()
    expect(() => splitAmounts(Number.NaN)).toThrow()
    expect(() => splitAmounts(100, [])).toThrow()
  })
})

describe('milestoneLabel (from STORED milestones)', () => {
  it('shows the stored title and percentage', () => {
    expect(milestoneLabel({ milestone_number: 1, title: 'Advance Payment', percentage: 30 })).toBe(
      'Advance Payment (30%)',
    )
  })

  it('shows whatever split was stored, e.g. a legacy 20%', () => {
    expect(milestoneLabel({ milestone_number: 1, title: 'Project Start / Mobilisation', percentage: 20 })).toBe(
      'Project Start / Mobilisation (20%)',
    )
  })

  it('falls back to "Milestone n" without a title and omits a missing percentage', () => {
    expect(milestoneLabel({ milestone_number: 2, title: null, percentage: null })).toBe('Milestone 2')
    expect(milestoneLabel({ milestone_number: 3, title: '  ' })).toBe('Milestone 3')
  })
})

describe('splitSummary (from STORED milestones)', () => {
  it('orders by milestone number', () => {
    expect(
      splitSummary([
        { milestone_number: 3, percentage: 30 },
        { milestone_number: 1, percentage: 30 },
        { milestone_number: 2, percentage: 40 },
      ]),
    ).toBe('30/40/30')
  })

  it('reflects legacy 20 / 40 / 40 projects as stored', () => {
    expect(
      splitSummary(
        [
          { milestone_number: 1, percentage: 20 },
          { milestone_number: 2, percentage: 40 },
          { milestone_number: 3, percentage: 40 },
        ],
        ' / ',
      ),
    ).toBe('20 / 40 / 40')
  })

  it('returns null rather than guessing when data is missing', () => {
    expect(splitSummary([])).toBeNull()
    expect(splitSummary(null)).toBeNull()
    expect(splitSummary([{ milestone_number: 1, percentage: 30 }, { milestone_number: 2 }])).toBeNull()
  })
})

describe('projectLabel (from STORED milestones)', () => {
  it('shows the stored split', () => {
    expect(
      projectLabel([
        { milestone_number: 1, percentage: 30 },
        { milestone_number: 2, percentage: 40 },
        { milestone_number: 3, percentage: 30 },
      ]),
    ).toBe('Project (30/40/30)')
  })

  it('shows just "Project" when there are no milestones yet', () => {
    expect(projectLabel([])).toBe('Project')
    expect(projectLabel(undefined)).toBe('Project')
  })
})
