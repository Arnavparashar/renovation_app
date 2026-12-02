/**
 * Builds the Delhi NCR locality dataset from sources that can be checked:
 *  1. numbered sectors, generated only for ranges a published source states (VERIFIED_SECTORS);
 *  2. named localities from the India Post pincode directory (data.gov.in, Government Open Data
 *     License – India), when its CSV is supplied (see scripts/build-ncr-localities.ts).
 * Pure functions, unit-tested; the script does the file reading and writing.
 */
import type { Locality, LocalityDataset, LocalitySource, NcrCity } from './types'

export interface SectorRange {
  /** Name before the number, e.g. "Dwarka Sector" or "Sector". */
  prefix: string
  city: NcrCity
  from: number
  to: number
  /** Lettered sectors the source names explicitly, e.g. "16C". */
  extra?: string[]
  /** Id of the source in SOURCES. */
  source: string
}

export const WIKIPEDIA_LICENCE = 'CC BY-SA 4.0 (facts only: sector numbers; no text copied)'

/** Sources read for the sector ranges (2026-12-02). */
export const SECTOR_SOURCES: LocalitySource[] = [
  {
    id: 'wikipedia-dwarka',
    title: 'Dwarka, Delhi (Wikipedia)',
    url: 'https://en.wikipedia.org/wiki/Dwarka,_Delhi',
    licence: WIKIPEDIA_LICENCE,
    retrieved: '2026-12-02',
    used: 'Dwarka Sub-City sectors 1 to 29; Sector 16-C named',
  },
  {
    id: 'wikipedia-faridabad',
    title: 'Faridabad (Wikipedia)',
    url: 'https://en.wikipedia.org/wiki/Faridabad',
    licence: WIKIPEDIA_LICENCE,
    retrieved: '2026-12-02',
    used: 'Greater Faridabad sectors 66 to 89 (66–74 industrial, 75–89 residential)',
  },
]

/** Sector ranges stated by a source. Anything not stated stays out (NOT_INCLUDED). */
export const VERIFIED_SECTORS: SectorRange[] = [
  { prefix: 'Dwarka Sector', city: 'Delhi', from: 1, to: 29, extra: ['16C'], source: 'wikipedia-dwarka' },
  { prefix: 'Sector', city: 'Faridabad', from: 66, to: 89, source: 'wikipedia-faridabad' },
]

/** Sector groups the brief asks for whose numbering no source read so far confirms. */
export const NOT_INCLUDED: string[] = [
  'Noida sectors: Wikipedia gives a count (168 residential sectors, 2021), not the list of numbers',
  'Greater Noida numbered and Greek-letter sectors: named (Alpha, Beta, Gamma, Delta, Mu, Omicron, Xi, Tau) but not enumerated',
  'Greater Noida West sectors: only 1, 2, 3, 4, 10, 12, 16B, 16C mentioned in passing; no full list',
  'Gurugram sectors: Wikipedia gives a count (115), not the numbers; sector 13 is reported as a later addition',
  'DLF City Phases 1–5 (Gurugram): no source page available',
  'Faridabad sectors below 66: not stated',
  'Rohini sectors (Delhi): no range stated',
  'Vaishali and Vasundhara sectors (Ghaziabad): no source page available',
]

/** Well-known areas shown first on an empty field, when the dataset contains them. */
export const POPULAR: { name: string; city: NcrCity }[] = [
  { name: 'Indirapuram', city: 'Ghaziabad' },
  { name: 'Raj Nagar Extension', city: 'Ghaziabad' },
  { name: 'Crossings Republik', city: 'Ghaziabad' },
  { name: 'Vaishali', city: 'Ghaziabad' },
  { name: 'Saket', city: 'Delhi' },
  { name: 'Lajpat Nagar', city: 'Delhi' },
  { name: 'Dwarka Sector 10', city: 'Delhi' },
  { name: 'Rohini Sector 7', city: 'Delhi' },
  { name: 'Sohna Road', city: 'Gurugram' },
  { name: 'DLF Phase 1', city: 'Gurugram' },
  { name: 'Sector 62', city: 'Noida' },
  { name: 'Greater Noida West', city: 'Greater Noida' },
  { name: 'Sector 75', city: 'Faridabad' },
]

export function sectorLocalities(ranges: SectorRange[] = VERIFIED_SECTORS): Locality[] {
  const out: Locality[] = []
  for (const r of ranges) {
    for (let n = r.from; n <= r.to; n++) out.push({ name: `${r.prefix} ${n}`, city: r.city, kind: 'sector' })
    for (const x of r.extra ?? []) out.push({ name: `${r.prefix} ${x}`, city: r.city, kind: 'sector' })
  }
  return out
}

// ── India Post pincode directory ─────────────────────────────────────────────────────────────────

/** Minimal CSV reader (quoted fields, doubled quotes, CRLF). Header names are lower-cased. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim()))
  if (!header) return []
  const keys = header.map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[^a-z]/g, ''),
  )
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])))
}

const field = (row: Record<string, string>, ...names: string[]) => {
  for (const n of names) if (row[n]) return row[n]
  return ''
}

/**
 * The NCR city of a directory row, or null outside the six cities. Gautam Buddha Nagar covers both
 * Noida and Greater Noida: an office whose name says "Greater Noida" goes there, the rest to Noida
 * (recorded as an approximation in docs/POLISH.md of the app).
 */
export function cityOf(row: Record<string, string>): NcrCity | null {
  const state = field(row, 'statename', 'state').toUpperCase()
  const district = field(row, 'districtname', 'district').toUpperCase()
  const office = field(row, 'officename', 'office').toUpperCase()
  if (state === 'DELHI' || state === 'NCT OF DELHI') return 'Delhi'
  if (state === 'HARYANA') {
    if (district === 'GURGAON' || district === 'GURUGRAM') return 'Gurugram'
    if (district === 'FARIDABAD') return 'Faridabad'
    return null
  }
  if (state === 'UTTAR PRADESH') {
    if (district === 'GHAZIABAD') return 'Ghaziabad'
    if (district === 'GAUTAM BUDDHA NAGAR' || district === 'GAUTAM BUDH NAGAR')
      return /GREATER\s*NOIDA/.test(office) ? 'Greater Noida' : 'Noida'
  }
  return null
}

const ACRONYMS = new Set([
  'DLF',
  'DDA',
  'HUDA',
  'IIT',
  'JNU',
  'AIIMS',
  'NIT',
  'GTB',
  'IP',
  'CGO',
  'MCD',
  'IFFCO',
  'BHEL',
])

/** "INDIRAPURAM S.O" → "Indirapuram"; "SECTOR 16B B.O" → "Sector 16B"; "DLF PH-I" stays an acronym. */
export function cleanOfficeName(raw: string): string {
  const base = raw
    .replace(/\s+/g, ' ')
    .replace(/\s*\b(?:[BSH]\.?\s?O\.?|G\.?P\.?O\.?|MDG|NSH|NSD)\s*$/i, '')
    .trim()
  return base
    .split(' ')
    .map((w) =>
      w
        .split('-')
        .map((part) => {
          const up = part.toUpperCase()
          if (ACRONYMS.has(up) || /^[IVX]+$/.test(up)) return up // DLF, Phase II
          if (/^\d/.test(part)) return up // 16B
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
        })
        .join('-'),
    )
    .join(' ')
}

/** Named localities from directory rows (post office names in the six cities, deduplicated). */
export function indiaPostLocalities(rows: Record<string, string>[]): Locality[] {
  const out: Locality[] = []
  for (const row of rows) {
    const city = cityOf(row)
    const office = field(row, 'officename', 'office')
    if (!city || !office) continue
    const name = cleanOfficeName(office)
    if (name.length < 3) continue
    out.push({ name, city, kind: 'locality' })
  }
  return out
}

/** Merge, deduplicate (name + city, ignoring case), mark popular, sort by city then name. */
export function buildDataset({
  generatedAt,
  indiaPost,
  indiaPostSource,
}: {
  generatedAt: string
  indiaPost?: Record<string, string>[]
  indiaPostSource?: LocalitySource
}): LocalityDataset {
  const seen = new Map<string, Locality>()
  for (const l of [...sectorLocalities(), ...(indiaPost ? indiaPostLocalities(indiaPost) : [])]) {
    const key = `${l.city}|${l.name.toLowerCase()}`
    if (!seen.has(key)) seen.set(key, l)
  }
  for (const p of POPULAR) {
    const hit = seen.get(`${p.city}|${p.name.toLowerCase()}`)
    if (hit) hit.popular = true
  }
  const localities = Array.from(seen.values()).sort(
    (a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name, 'en', { numeric: true }),
  )
  const notIncluded = indiaPost
    ? NOT_INCLUDED
    : [...NOT_INCLUDED, 'Named localities: the India Post pincode directory CSV was not supplied to this build']
  return {
    version: 1,
    generatedAt,
    sources: indiaPostSource ? [...SECTOR_SOURCES, indiaPostSource] : SECTOR_SOURCES,
    notIncluded,
    localities,
  }
}
