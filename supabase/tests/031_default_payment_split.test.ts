/**
 * Static checks for migration 031 (no database needed):
 * - it only redefines public.create_project_milestones() (+ a REVOKE): no statement touches existing data
 * - the split it writes matches DEFAULT_PAYMENT_SPLIT in src/lib/payments/split.ts (names, descriptions, %)
 * - it keeps the 005 safety settings and the "no quotation" condition
 * The behaviour itself is verified separately against a throwaway local Postgres container.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PAYMENT_SPLIT } from '@/lib/payments/split'

const sql = readFileSync(
  fileURLToPath(new URL('../migrations/031_default_payment_split_30_40_30.sql', import.meta.url)),
  'utf8',
)

const withoutComments = sql.replace(/--[^\n]*/g, '')
const bodyMatch = withoutComments.match(/AS \$\$([\s\S]*?)\$\$;/)
const body = bodyMatch?.[1] ?? ''
const outsideBody = withoutComments.replace(/AS \$\$[\s\S]*?\$\$;/, 'AS <body>;')

describe('migration 031', () => {
  it('only redefines the trigger function and re-states its REVOKE', () => {
    const statements = outsideBody
      .split(';')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    expect(statements).toHaveLength(2)
    expect(statements[0]).toMatch(/^CREATE OR REPLACE FUNCTION public\.create_project_milestones\(\)/)
    expect(statements[1]).toBe(
      'REVOKE EXECUTE ON FUNCTION public.create_project_milestones() FROM PUBLIC, anon, authenticated',
    )
  })

  it('contains no statement that changes existing data or schema', () => {
    expect(withoutComments).not.toMatch(/\b(UPDATE|DELETE|TRUNCATE|DROP|ALTER)\b/i)
    // The only INSERT is the one inside the trigger body (new rows for the new booking).
    expect(outsideBody).not.toMatch(/\bINSERT\b/i)
  })

  it('keeps the safety settings and only acts on project bookings without a quotation', () => {
    expect(withoutComments).toMatch(/SECURITY DEFINER SET search_path = public/)
    expect(body).toMatch(/IF NEW\.booking_type = 'project' AND NEW\.quotation_id IS NULL THEN/)
  })

  it('writes exactly the DEFAULT_PAYMENT_SPLIT stages (names, descriptions, percentages)', () => {
    const rows = Array.from(body.matchAll(/\(NEW\.id,\s*(\d),\s*'([^']*)',\s*'([^']*)',\s*(\d+),/g)).map((m) => ({
      n: Number(m[1]),
      name: m[2],
      description: m[3],
      percentage: Number(m[4]),
    }))
    expect(rows).toEqual(
      DEFAULT_PAYMENT_SPLIT.map((s, i) => ({
        n: i + 1,
        name: s.name,
        description: s.description,
        percentage: s.percentage,
      })),
    )
  })

  it('computes the first two amounts from the same percentages and puts the remainder last', () => {
    const [first, second] = DEFAULT_PAYMENT_SPLIT
    const factor = (p: number) => (p / 100).toFixed(2)
    expect(body).toContain(`m1 := ROUND(NEW.total_amount * ${factor(first.percentage)}, 2)`)
    expect(body).toContain(`m2 := ROUND(NEW.total_amount * ${factor(second.percentage)}, 2)`)
    expect(body).toMatch(/NEW\.total_amount - m1 - m2\)/)
  })
})
