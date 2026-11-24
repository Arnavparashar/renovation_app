/**
 * Project payment split: the single source of truth in code.
 *
 * Standard split is 30 / 40 / 30 (owner decision, PRD Q13). It is the default for new quotations
 * and the fallback when a quotation has no schedule. Projects without a quotation get the same split
 * from the database function `create_project_milestones` (migration 031), which mirrors this constant.
 *
 * Screens must always show a project's STORED milestones (title + percentage), never this constant:
 * a quotation may set its own schedule, and older projects were created with 20 / 40 / 40.
 *
 * Safe to import from Client Components.
 */

export interface SplitStage {
  /** Shown to customers on quotations and milestones. */
  name: string
  percentage: number
  description: string
}

export const DEFAULT_PAYMENT_SPLIT: readonly SplitStage[] = Object.freeze([
  { name: 'Advance Payment', percentage: 30, description: 'On acceptance of quotation' },
  { name: 'Work in Progress', percentage: 40, description: 'Mid-project milestone' },
  { name: 'Completion & Handover', percentage: 30, description: 'On project completion' },
])

/**
 * Splits `total` into one amount per stage, rounded to paise. Any rounding remainder goes on the last
 * stage, so the amounts always add up to `total` exactly. Throws if the percentages don't sum to 100.
 */
export function splitAmounts(total: number, split: readonly SplitStage[] = DEFAULT_PAYMENT_SPLIT): number[] {
  if (!Number.isFinite(total) || total < 0) throw new Error(`Invalid total amount: ${total}`)
  if (split.length === 0) throw new Error('Payment split has no stages')
  const pct = split.reduce((sum, s) => sum + s.percentage, 0)
  if (Math.abs(pct - 100) > 1e-9) throw new Error(`Payment split percentages sum to ${pct}, not 100`)

  const totalPaise = Math.round(total * 100)
  const paise = split.map((s) => Math.round((totalPaise * s.percentage) / 100))
  paise[paise.length - 1] = totalPaise - paise.slice(0, -1).reduce((a, b) => a + b, 0)
  return paise.map((p) => p / 100)
}

/** The fields of a stored milestone that labels need. */
export interface MilestoneLike {
  milestone_number: number
  title?: string | null
  percentage?: number | null
}

/** "Advance Payment (30%)" from a STORED milestone. Falls back to "Milestone 1" when there is no title. */
export function milestoneLabel(m: MilestoneLike): string {
  const name = m.title?.trim() || `Milestone ${m.milestone_number}`
  return typeof m.percentage === 'number' && Number.isFinite(m.percentage) ? `${name} (${m.percentage}%)` : name
}

/**
 * "30/40/30" from a project's STORED milestones, ordered by milestone number.
 * Returns null when there are no milestones or any percentage is missing, so callers show no split
 * rather than a guessed one.
 */
export function splitSummary(milestones: readonly MilestoneLike[] | null | undefined, separator = '/'): string | null {
  if (!milestones || milestones.length === 0) return null
  const sorted = [...milestones].sort((a, b) => a.milestone_number - b.milestone_number)
  if (sorted.some((m) => typeof m.percentage !== 'number' || !Number.isFinite(m.percentage))) return null
  return sorted.map((m) => m.percentage).join(separator)
}

/** "Project (30/40/30)" from a project's STORED milestones, or just "Project" when the split is unknown. */
export function projectLabel(milestones: readonly MilestoneLike[] | null | undefined): string {
  const split = splitSummary(milestones)
  return split ? `Project (${split})` : 'Project'
}
