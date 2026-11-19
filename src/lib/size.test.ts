import { describe, expect, it } from 'vitest'
import {
  BHK_SIZES,
  DEFAULT_SIZE,
  computeSize,
  decodeSize,
  encodeSize,
  formatBoth,
  sizeFromSaved,
  sizePayload,
  toFeet,
  toSqft,
  type SizeValue,
} from './size'

const v = (patch: Partial<SizeValue>): SizeValue => ({ ...DEFAULT_SIZE, ...patch })
const room = (name: string, length: string, width: string) => ({ id: name, name, length, width })

describe('unit conversion', () => {
  it('converts square metres and metres to feet', () => {
    expect(toSqft(100, 'sqm')).toBeCloseTo(1076.39, 2)
    expect(toSqft(100, 'sqft')).toBe(100)
    expect(toFeet(3, 'm')).toBeCloseTo(9.84, 2)
  })
})

describe('computeSize', () => {
  it('BHK preset uses the typical size, or the typed area as an override', () => {
    expect(computeSize(v({ mode: 'bhk_preset', bhk: '2BHK' })).areaSqft).toBe(BHK_SIZES['2BHK'].sqft)
    expect(computeSize(v({ mode: 'bhk_preset', bhk: '2BHK', area: '1050' })).areaSqft).toBe(1050)
  })

  it('total area converts sq m to sq ft', () => {
    expect(computeSize(v({ mode: 'total_area', area: '100', areaUnit: 'sqm' })).areaSqft).toBe(1076.4)
  })

  it('room-wise sums the rooms and skips fully empty rows', () => {
    const r = computeSize(
      v({
        mode: 'room_wise',
        rooms: [room('Living room', '12', '18'), room('Bedroom', '10', '11'), room('Empty', '', '')],
      }),
    )
    expect(r.errors).toEqual([])
    expect(r.areaSqft).toBe(326)
    expect(r.rooms.map((x) => x.area_sqft)).toEqual([216, 110])
  })

  it('room-wise in metres stores feet', () => {
    const r = computeSize(v({ mode: 'room_wise', dimUnit: 'm', rooms: [room('Hall', '4', '5')] }))
    expect(r.rooms[0].length_ft).toBeCloseTo(13.12, 2)
    expect(r.areaSqft).toBeCloseTo(215.3, 1)
  })

  it('reports half-filled and implausible rooms, and returns no area while there are errors', () => {
    const half = computeSize(v({ mode: 'room_wise', rooms: [room('Kitchen', '10', '')] }))
    expect(half.errors[0]).toMatch(/Kitchen: enter both/)
    expect(half.areaSqft).toBe(0)
    const huge = computeSize(v({ mode: 'room_wise', rooms: [room('Hall', '500', '10')] }))
    expect(huge.errors[0]).toMatch(/dimensions look off/)
  })

  it('rejects totals outside the plausible range', () => {
    expect(computeSize(v({ mode: 'total_area', area: '10' })).errors[0]).toMatch(/between 50 and/)
    expect(computeSize(v({ mode: 'total_area', area: 'abc' })).errors[0]).toBe('Enter a valid area')
  })
})

describe('sizePayload', () => {
  it('is null until there is a valid size', () => {
    expect(sizePayload(v({ mode: 'total_area', area: '' }))).toBeNull()
    expect(sizePayload(v({ mode: 'total_area', area: '1200' }))).toEqual({
      sizeMode: 'total_area',
      areaSqft: 1200,
      bhk: null,
      rooms: [],
    })
  })
})

describe('URL handoff', () => {
  it('round-trips room-wise sizes', () => {
    const original = v({
      mode: 'room_wise',
      dimUnit: 'ft',
      rooms: [room('Living room', '12', '18'), room('Bedroom', '10', '11')],
    })
    const params = Object.fromEntries(new URLSearchParams(encodeSize(original)))
    const back = decodeSize(params)!
    expect(computeSize(back).areaSqft).toBe(computeSize(original).areaSqft)
  })

  it('rejects unknown modes and caps untrusted input', () => {
    expect(decodeSize({ mode: 'evil' })).toBeNull()
    const d = decodeSize({ mode: 'total_area', area: '12345678901234', au: 'parsecs' })!
    expect(d.area).toHaveLength(10)
    expect(d.areaUnit).toBe('sqft')
    const many = Array.from({ length: 50 }, (_, i) => `R${i}:10x10`).join(';')
    expect(decodeSize({ mode: 'room_wise', rooms: many })!.rooms).toHaveLength(20)
  })
})

describe('sizeFromSaved', () => {
  it('prefers saved rooms, then the saved area, then the default', () => {
    expect(sizeFromSaved({ rooms_detail: [{ name: 'Hall', length_ft: 10, width_ft: 12, area_sqft: 120 }] }).mode).toBe(
      'room_wise',
    )
    expect(sizeFromSaved({ carpet_area_sqft: '950' })).toMatchObject({ mode: 'total_area', area: '950' })
    expect(sizeFromSaved({})).toEqual(DEFAULT_SIZE)
  })
})

describe('formatBoth', () => {
  it('shows sq ft and sq m', () => {
    expect(formatBoth(1076.39)).toBe('1,076 sq ft (100 sq m)')
  })
})
