import { describe, expect, it } from 'vitest'

import {
  buildDataset,
  cityOf,
  cleanOfficeName,
  indiaPostLocalities,
  parseCsv,
  sectorLocalities,
  VERIFIED_SECTORS,
} from './build'
import dataset from './ncr-localities.json'

const CSV = [
  'circlename,regionname,divisionname,officename,pincode,officetype,delivery,district,statename',
  'Delhi Circle,DR,Delhi South,"SAKET S.O",110017,S.O,Delivery,SOUTH DELHI,DELHI',
  'UP Circle,Ghaziabad,Ghaziabad,INDIRAPURAM S.O,201014,S.O,Delivery,GHAZIABAD,UTTAR PRADESH',
  'UP Circle,Ghaziabad,Ghaziabad,GREATER NOIDA S.O,201310,S.O,Delivery,GAUTAM BUDDHA NAGAR,UTTAR PRADESH',
  'UP Circle,Ghaziabad,Ghaziabad,SECTOR 16B B.O,201301,B.O,Delivery,GAUTAM BUDDHA NAGAR,UTTAR PRADESH',
  'Haryana,Ambala,Gurgaon,DLF PH-I S.O,122002,S.O,Delivery,GURGAON,HARYANA',
  'Haryana,Ambala,Karnal,KARNAL H.O,132001,H.O,Delivery,KARNAL,HARYANA',
  'Delhi Circle,DR,Delhi South,"SAKET S.O",110017,S.O,Delivery,SOUTH DELHI,DELHI',
].join('\r\n')

describe('verified sector ranges', () => {
  it('generates every number of each range plus the named lettered sectors', () => {
    const s = sectorLocalities()
    const dwarka = s.filter((l) => l.name.startsWith('Dwarka Sector'))
    expect(dwarka).toHaveLength(29 + 1)
    expect(dwarka.map((l) => l.name)).toContain('Dwarka Sector 16C')
    expect(s.filter((l) => l.city === 'Faridabad').map((l) => l.name)).toEqual(
      Array.from({ length: 24 }, (_, i) => `Sector ${66 + i}`),
    )
  })

  it('every range names a source', () => {
    for (const r of VERIFIED_SECTORS) expect(dataset.sources.map((s) => s.id)).toContain(r.source)
  })
})

describe('India Post directory', () => {
  const rows = parseCsv(CSV)

  it('reads quoted CSV with CRLF and lower-cased headers', () => {
    expect(rows).toHaveLength(7)
    expect(rows[0].officename).toBe('SAKET S.O')
    expect(rows[0].statename).toBe('DELHI')
  })

  it('maps rows to the six NCR cities and drops the rest', () => {
    expect(rows.map(cityOf)).toEqual(['Delhi', 'Ghaziabad', 'Greater Noida', 'Noida', 'Gurugram', null, 'Delhi'])
  })

  it('cleans office names', () => {
    expect(cleanOfficeName('INDIRAPURAM S.O')).toBe('Indirapuram')
    expect(cleanOfficeName('SECTOR 16B B.O')).toBe('Sector 16B')
    expect(cleanOfficeName('LAJPAT NAGAR H.O')).toBe('Lajpat Nagar')
    expect(cleanOfficeName('DLF PH-I S.O')).toBe('DLF Ph-I')
  })

  it('merges, deduplicates and marks popular places', () => {
    const d = buildDataset({ generatedAt: '2026-12-02', indiaPost: rows })
    expect(d.localities.filter((l) => l.name === 'Saket')).toHaveLength(1)
    expect(d.localities.find((l) => l.name === 'Indirapuram')?.popular).toBe(true)
    expect(indiaPostLocalities(rows).every((l) => l.kind === 'locality')).toBe(true)
  })
})

describe('unverified entries', () => {
  it('are flagged, and verified entries win on duplicates', () => {
    const d = buildDataset({ generatedAt: '2026-12-02' })
    const dwarka10 = d.localities.find((l) => l.name === 'Dwarka Sector 10')
    expect(dwarka10?.unverified).toBeUndefined()
    const noida62 = d.localities.find((l) => l.name === 'Sector 62' && l.city === 'Noida')
    expect(noida62?.unverified).toBe(true)
    expect(d.sources.map((s) => s.id)).toContain('unverified-general-knowledge')
  })

  it('cover every NCR city', () => {
    const d = buildDataset({ generatedAt: '2026-12-02' })
    const cities = new Set(d.localities.map((l) => l.city))
    expect(Array.from(cities).sort()).toEqual(['Delhi', 'Faridabad', 'Ghaziabad', 'Greater Noida', 'Gurugram', 'Noida'])
  })
})

describe('committed dataset', () => {
  it('has version 1, sources, and only the six NCR cities', () => {
    expect(dataset.version).toBe(1)
    expect(dataset.sources.length).toBeGreaterThan(0)
    const cities = new Set(dataset.localities.map((l) => l.city))
    for (const c of Array.from(cities))
      expect(['Delhi', 'Noida', 'Greater Noida', 'Ghaziabad', 'Gurugram', 'Faridabad']).toContain(c)
  })

  it('has no duplicate names within a city', () => {
    const keys = dataset.localities.map((l) => `${l.city}|${l.name.toLowerCase()}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
