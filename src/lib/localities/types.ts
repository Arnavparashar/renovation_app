/**
 * Delhi NCR locality dataset (ncr-localities.json), shared by the website and the mobile app
 * (the app copies it with `npm run sync:web`). Built by scripts/build-ncr-localities.ts.
 */

export type NcrCity = 'Delhi' | 'Noida' | 'Greater Noida' | 'Ghaziabad' | 'Gurugram' | 'Faridabad'

export interface Locality {
  /** Display name, e.g. "Dwarka Sector 10", "Sector 75", "Indirapuram". */
  name: string
  city: NcrCity
  /** `sector`: generated from a verified sector range. `locality`: a named place from a source. */
  kind: 'sector' | 'locality'
  /** Shown first when the field is empty. */
  popular?: boolean
  /** Written from general knowledge, not from a checked source: review later (docs/POLISH.md). */
  unverified?: true
}

export interface LocalitySource {
  id: string
  title: string
  url: string
  licence: string
  /** Date the source was read (YYYY-MM-DD). */
  retrieved: string
  /** What was taken from it. */
  used: string
}

export interface LocalityDataset {
  version: 1
  generatedAt: string
  sources: LocalitySource[]
  /** Ranges or groups left out because no source confirmed them. */
  notIncluded: string[]
  localities: Locality[]
}
