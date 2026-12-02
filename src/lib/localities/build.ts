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
  { name: 'Sector 50', city: 'Noida' },
  { name: 'Golf Course Road', city: 'Gurugram' },
  { name: 'Alpha 1', city: 'Greater Noida' },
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

// ── Unverified (owner decision 2026-12-02) ───────────────────────────────────────────────────────
// Written from general knowledge so every NCR city has suggestions now. NOT checked against a
// source: some numbers may not exist and some places may be missing. Free text is always allowed,
// so a wrong or missing entry never blocks anyone. Review later (app docs/POLISH.md › item 3).

export const UNVERIFIED_SOURCE: LocalitySource = {
  id: 'unverified-general-knowledge',
  title: 'Written from general knowledge (unverified, review later)',
  url: '',
  licence: 'n/a (no source text used)',
  retrieved: '2026-12-02',
  used: 'Sector ranges and well-known localities not yet confirmed by a source; every entry has `unverified: true`',
}

const range = (prefix: string, city: NcrCity, from: number, to: number, extra: string[] = []): SectorRange => ({
  prefix,
  city,
  from,
  to,
  extra,
  source: UNVERIFIED_SOURCE.id,
})

export const UNVERIFIED_SECTORS: SectorRange[] = [
  range('Sector', 'Noida', 1, 168, ['15A', '16A', '16B', '21A', '38A']),
  range('Sector', 'Gurugram', 1, 115, ['10A', '37C', '37D']),
  range('Sector', 'Faridabad', 1, 65, ['15A']),
  range('Rohini Sector', 'Delhi', 1, 38),
  range('Vaishali Sector', 'Ghaziabad', 1, 6),
  range('Vasundhara Sector', 'Ghaziabad', 1, 19),
  range('Greater Noida West Sector', 'Greater Noida', 1, 4, ['10', '12', '16', '16B', '16C']),
  range('Knowledge Park', 'Greater Noida', 1, 5),
  range('DLF Phase', 'Gurugram', 1, 5),
  range('Sushant Lok', 'Gurugram', 1, 3),
  range('South City', 'Gurugram', 1, 2),
  range('Mayur Vihar Phase', 'Delhi', 1, 3),
  range('Greater Kailash', 'Delhi', 1, 2),
]

/** Greater Noida's Greek-letter sectors with their numbered parts. */
const GREEK: [string, string[]][] = [
  ['Alpha', ['1', '2']],
  ['Beta', ['1', '2']],
  ['Gamma', ['1', '2']],
  ['Delta', ['1', '2', '3']],
  ['Mu', ['1', '2']],
  ['Pi', ['1', '2']],
  ['Chi', ['1', '2', '3', '4', '5']],
  ['Phi', ['1', '2', '3', '4']],
  ['Omega', ['1', '2', '3']],
  ['Omicron', ['1', '1A', '2', '3']],
  ['Zeta', ['1', '2']],
  ['Eta', ['1', '2']],
  ['Sigma', ['1', '2', '3', '4']],
  ['Xu', ['1', '2', '3']],
]

const named = (city: NcrCity, names: string[]) => names.map((name) => ({ name, city }))

export const UNVERIFIED_NAMED: { name: string; city: NcrCity }[] = [
  ...named('Delhi', [
    'Saket',
    'Lajpat Nagar',
    'Hauz Khas',
    'Green Park',
    'Defence Colony',
    'South Extension',
    'Kailash Colony',
    'East of Kailash',
    'Chittaranjan Park',
    'Greater Kailash',
    'Malviya Nagar',
    'Sheikh Sarai',
    'Panchsheel Park',
    'Vasant Kunj',
    'Vasant Vihar',
    'Munirka',
    'RK Puram',
    'Safdarjung Enclave',
    'Chhattarpur',
    'Mehrauli',
    'Kalkaji',
    'Nehru Place',
    'Govindpuri',
    'Okhla',
    'Jasola',
    'Sarita Vihar',
    'Sukhdev Vihar',
    'Friends Colony',
    'New Friends Colony',
    'Jangpura',
    'Nizamuddin',
    'Lodhi Colony',
    'Jor Bagh',
    'Golf Links',
    'Sunder Nagar',
    'Chanakyapuri',
    'Connaught Place',
    'Karol Bagh',
    'Rajendra Nagar',
    'Patel Nagar',
    'Kirti Nagar',
    'Rajouri Garden',
    'Tilak Nagar',
    'Janakpuri',
    'Vikaspuri',
    'Uttam Nagar',
    'Punjabi Bagh',
    'Paschim Vihar',
    'Pitampura',
    'Shalimar Bagh',
    'Ashok Vihar',
    'Model Town',
    'Mukherjee Nagar',
    'Kamla Nagar',
    'Civil Lines',
    'Shakti Nagar',
    'Burari',
    'Narela',
    'Rohini',
    'Dwarka',
    'Palam',
    'Mahipalpur',
    'Najafgarh',
    'Laxmi Nagar',
    'Preet Vihar',
    'Patparganj',
    'Mayur Vihar',
    'Karkardooma',
    'Anand Vihar',
    'Vivek Vihar',
    'Krishna Nagar',
    'Shahdara',
    'Dilshad Garden',
    'Daryaganj',
    'Paharganj',
    'Sangam Vihar',
    'Tughlakabad',
    'Badarpur',
  ]),
  ...named('Ghaziabad', [
    'Indirapuram',
    'Raj Nagar Extension',
    'Raj Nagar',
    'Crossings Republik',
    'Vaishali',
    'Vasundhara',
    'Kaushambi',
    'Vijay Nagar',
    'Kavi Nagar',
    'Shastri Nagar',
    'Nehru Nagar',
    'Govindpuram',
    'Sahibabad',
    'Mohan Nagar',
    'Pratap Vihar',
    'Siddharth Vihar',
    'Shalimar Garden',
    'Rajendra Nagar',
    'Ahinsa Khand 1',
    'Ahinsa Khand 2',
    'Niti Khand 1',
    'Niti Khand 2',
    'Niti Khand 3',
    'Shakti Khand 1',
    'Shakti Khand 2',
    'Shakti Khand 3',
    'Shakti Khand 4',
    'Nyay Khand 1',
    'Nyay Khand 2',
    'Nyay Khand 3',
    'Gyan Khand 1',
    'Gyan Khand 2',
    'Gyan Khand 3',
    'Gyan Khand 4',
    'Abhay Khand 1',
    'Abhay Khand 2',
    'Abhay Khand 3',
    'Lal Kuan',
    'Loni',
    'Modinagar',
    'Muradnagar',
    'Wave City',
  ]),
  ...named('Gurugram', [
    'Sohna Road',
    'Golf Course Road',
    'Golf Course Extension Road',
    'MG Road',
    'Cyber City',
    'Udyog Vihar',
    'Palam Vihar',
    'New Palam Vihar',
    'Nirvana Country',
    'Sun City',
    'Malibu Towne',
    'Ardee City',
    'Mayfield Garden',
    'Rajiv Nagar',
    'Shivaji Nagar',
    'Old Gurugram',
    'Dwarka Expressway',
    'Manesar',
    'Sohna',
  ]),
  ...named('Greater Noida', [
    'Greater Noida West',
    'Noida Extension',
    'Pari Chowk',
    'Gaur City 1',
    'Gaur City 2',
    'Techzone 4',
    'Jaypee Greens',
    'Swarn Nagri',
    'Surajpur',
    'Kasna',
  ]),
  ...named('Faridabad', [
    'Greater Faridabad',
    'NIT Faridabad',
    'Old Faridabad',
    'Ballabgarh',
    'Surajkund',
    'Sainik Colony',
  ]),
]

export function unverifiedLocalities(): Locality[] {
  const sectors = sectorLocalities(UNVERIFIED_SECTORS)
  const greek = GREEK.flatMap(([name, parts]) =>
    parts.map((n) => ({ name: `${name} ${n}`, city: 'Greater Noida' as NcrCity, kind: 'sector' as const })),
  )
  const places = UNVERIFIED_NAMED.map((p) => ({ ...p, kind: 'locality' as const }))
  return [...sectors, ...greek, ...places].map((l) => ({ ...l, unverified: true as const }))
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
  for (const l of [
    ...sectorLocalities(),
    ...(indiaPost ? indiaPostLocalities(indiaPost) : []),
    ...unverifiedLocalities(),
  ]) {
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
  const notIncluded = [
    'Unverified entries (unverified: true) fill the gaps below until a source confirms them:',
    ...NOT_INCLUDED,
    ...(indiaPost ? [] : ['Named localities from the India Post pincode directory: CSV not supplied to this build']),
  ]
  return {
    version: 1,
    generatedAt,
    sources: [...SECTOR_SOURCES, ...(indiaPostSource ? [indiaPostSource] : []), UNVERIFIED_SOURCE],
    notIncluded,
    localities,
  }
}
