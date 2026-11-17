import { describe, expect, it } from 'vitest'
import { buildMilestoneRows } from './milestones'

const schedule = [
  { milestone: 'Advance Payment', percentage: 25, amount: 25000, description: 'On acceptance' },
  { milestone: 'Work in Progress', percentage: 50, amount: 50000, description: 'Mid-project' },
  { milestone: 'Completion & Handover', percentage: 25, amount: 25000, description: 'Handover' },
]

describe('buildMilestoneRows', () => {
  it("uses the quotation's own schedule exactly as stored (no recalculation)", () => {
    const r = buildMilestoneRows(100000, schedule)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.rows.map((m) => [m.milestone_number, m.title, m.percentage, m.amount])).toEqual([
      [1, 'Advance Payment', 25, 25000],
      [2, 'Work in Progress', 50, 50000],
      [3, 'Completion & Handover', 25, 25000],
    ])
    expect(r.rows.every((m) => m.status === 'pending')).toBe(true)
  })

  it('does not "correct" stored amounts that differ from percentage × total', () => {
    const r = buildMilestoneRows(100000, [{ milestone: 'Only', percentage: 100, amount: 99999 }])
    expect(r.ok && r.rows[0].amount).toBe(99999)
  })

  it('falls back to the standard 30/40/30 split when the quotation has no schedule', () => {
    for (const empty of [[], null, undefined]) {
      const r = buildMilestoneRows(100000, empty)
      expect(r.ok).toBe(true)
      if (!r.ok) return
      expect(r.rows.map((m) => [m.title, m.percentage, m.amount])).toEqual([
        ['Advance Payment', 30, 30000],
        ['Work in Progress', 40, 40000],
        ['Completion & Handover', 30, 30000],
      ])
    }
  })

  it('accepts a numeric total stored as a string (Postgres numeric)', () => {
    const r = buildMilestoneRows('1000.50', [])
    expect(r.ok && r.rows.reduce((s, m) => s + Math.round(m.amount * 100), 0)).toBe(100050)
  })

  it('rejects a schedule item without a usable amount, naming the milestone', () => {
    const r = buildMilestoneRows(100000, [schedule[0], { milestone: 'Mid', percentage: 40 }])
    expect(r).toEqual({ ok: false, error: 'Payment milestone 2 in this quotation has no valid amount.' })
  })

  it('rejects a schedule item without a usable percentage', () => {
    const r = buildMilestoneRows(100000, [{ milestone: 'A', amount: 100 }])
    expect(r.ok).toBe(false)
  })

  it('rejects a missing total when it has to fall back to the default split', () => {
    expect(buildMilestoneRows(null, []).ok).toBe(false)
    expect(buildMilestoneRows(0, []).ok).toBe(false)
  })

  it('names untitled milestones "Milestone n"', () => {
    const r = buildMilestoneRows(100, [{ percentage: 100, amount: 100 }])
    expect(r.ok && r.rows[0].title).toBe('Milestone 1')
  })
})
