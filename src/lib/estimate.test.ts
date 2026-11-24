import { describe, expect, it } from 'vitest'
import {
  DELHI_NCR_PRICING,
  ESTIMATOR_SCOPE_TO_LEAD,
  QUALITY_TIERS,
  SERVICE_BASE,
  calcEstimate,
  formatINR,
  parseQualityTier,
} from './estimate'

describe('calcEstimate', () => {
  it('per-sq-ft services: rate × area, ±15%', () => {
    // Painting, Standard = ₹22/sq ft; 1000 sq ft → 22,000 → 18,700 … 25,300
    expect(calcEstimate('Painting', 1000, 'Standard')).toEqual({ low: 18700, high: 25300 })
  })

  it('fixed-price services ignore the area', () => {
    const a = calcEstimate('Modular Kitchen', 100, 'Premium')
    const b = calcEstimate('Modular Kitchen', 5000, 'Premium')
    expect(a).toEqual(b)
    expect(a).toEqual({ low: Math.round(280000 * 0.85), high: Math.round(280000 * 1.15) })
  })

  it('higher tiers never cost less', () => {
    for (const service of Object.keys(SERVICE_BASE)) {
      const tiers = (['Essential', 'Standard', 'Premium', 'Luxury'] as const).map(
        (q) => calcEstimate(service, 1000, q).low,
      )
      expect([...tiers].sort((x, y) => x - y)).toEqual(tiers)
    }
  })

  it('returns zero for an unknown service instead of throwing', () => {
    expect(calcEstimate('Rocket Science', 1000, 'Standard')).toEqual({ low: 0, high: 0 })
  })

  it('every estimator service has prices and a lead-form scope', () => {
    for (const service of Object.keys(SERVICE_BASE)) {
      expect(calcEstimate(service, 1000, 'Standard').high).toBeGreaterThan(0)
      expect(ESTIMATOR_SCOPE_TO_LEAD[service]).toBeTruthy()
    }
    expect(Object.keys(DELHI_NCR_PRICING)).toHaveLength(Object.keys(SERVICE_BASE).length)
  })
})

describe('formatINR', () => {
  it('uses lakh, thousand and plain rupee forms', () => {
    expect(formatINR(250000)).toBe('₹2.5L')
    expect(formatINR(18700)).toBe('₹19K')
    expect(formatINR(950)).toBe('₹950')
  })
})

describe('parseQualityTier', () => {
  it('returns a known tier', () => {
    for (const t of QUALITY_TIERS) expect(parseQualityTier(t)).toBe(t)
  })
  it.each([[undefined], [''], ['premium'], ['Ultra'], [['Premium']]])('returns undefined for %j', (v) => {
    expect(parseQualityTier(v)).toBeUndefined()
  })
})
