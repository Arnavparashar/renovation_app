import { describe, expect, it } from 'vitest'
import { bookingSchema, renovationRequestSchema } from './index'

const lead = {
  city: 'Noida',
  locality: 'Sector 62',
  propertyType: '3BHK',
  scope: ['kitchen'],
  fullName: 'Asha Verma',
  mobile: '+91 98765-43210',
}

describe('renovationRequestSchema (public lead form)', () => {
  it('accepts a minimal valid lead and normalises the mobile number', () => {
    const r = renovationRequestSchema.parse(lead)
    expect(r.mobile).toBe('+919876543210')
    expect(r.rooms).toEqual([])
    expect(r.isNewProperty).toBe(false)
  })

  it('turns empty optional strings into null', () => {
    const r = renovationRequestSchema.parse({ ...lead, email: '', notes: '  ', budget: '' })
    expect(r.email).toBeNull()
    expect(r.notes).toBeNull()
    expect(r.budget).toBeNull()
  })

  it.each([
    ['no scope', { scope: [] }],
    ['unknown scope', { scope: ['spaceship'] }],
    ['city outside NCR list', { city: 'Mumbai' }],
    ['bad mobile', { mobile: '12345' }],
    ['bad email', { email: 'not-an-email' }],
    ['name too short', { fullName: 'A' }],
    ['area too large', { areaSqft: 200000 }],
    ['too many rooms', { rooms: Array.from({ length: 31 }, () => ({ name: 'R', length_ft: 10, width_ft: 10 })) }],
  ])('rejects %s', (_label, patch) => {
    expect(renovationRequestSchema.safeParse({ ...lead, ...patch }).success).toBe(false)
  })

  // T6.7a: estimate_quality (migration 033) allows exactly these four tiers.
  it.each(['Essential', 'Standard', 'Premium', 'Luxury'])('accepts finish tier %s', (tier) => {
    expect(renovationRequestSchema.parse({ ...lead, estimateQuality: tier }).estimateQuality).toBe(tier)
  })

  it('treats a missing or empty finish tier as none', () => {
    expect(renovationRequestSchema.parse(lead).estimateQuality).toBeUndefined()
    expect(renovationRequestSchema.parse({ ...lead, estimateQuality: '' }).estimateQuality).toBeNull()
  })

  it.each([['Ultra'], ['premium'], [' Premium'], [3], [true]])('rejects finish tier %j', (tier) => {
    const r = renovationRequestSchema.safeParse({ ...lead, estimateQuality: tier })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues[0].path).toEqual(['estimateQuality'])
  })
})

describe('bookingSchema', () => {
  const booking = {
    service_id: '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70',
    booking_type: 'instant',
    description: 'Kitchen tap is leaking under the sink, needs replacing',
    address: '12 Main Road, Sector 62',
    city: 'Noida',
    scheduled_date: '2026-12-01',
    scheduled_time: '10:30',
  }

  it('accepts a valid booking', () => {
    expect(bookingSchema.safeParse(booking).success).toBe(true)
  })

  it.each([
    ['short description', { description: 'leak' }],
    ['bad date', { scheduled_date: '01/12/2026' }],
    ['bad time', { scheduled_time: '10.30am' }],
    ['negative area', { area_sqft: -5 }],
    ['non-uuid service', { service_id: 'tap' }],
  ])('rejects %s', (_label, patch) => {
    expect(bookingSchema.safeParse({ ...booking, ...patch }).success).toBe(false)
  })
})
