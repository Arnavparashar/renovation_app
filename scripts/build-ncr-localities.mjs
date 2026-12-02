/**
 * Writes src/lib/localities/ncr-localities.json (Delhi NCR localities for the website and the app).
 *
 *   node scripts/build-ncr-localities.mjs                       verified sector ranges only
 *   node scripts/build-ncr-localities.mjs path/to/pincode.csv   + India Post pincode directory
 *
 * The CSV is the India Post "All India Pincode Directory" from data.gov.in (Government Open Data
 * License – India). It is not committed; download it by hand and keep it outside the repo.
 * Node 24 imports the TypeScript builder directly (type stripping).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildDataset, parseCsv } from '../src/lib/localities/build.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const csvPath = process.argv[2]
const today = new Date().toISOString().slice(0, 10)

const dataset = buildDataset({
  generatedAt: today,
  indiaPost: csvPath ? parseCsv(readFileSync(csvPath, 'utf8')) : undefined,
  indiaPostSource: csvPath
    ? {
        id: 'india-post-pincode-directory',
        title: 'All India Pincode Directory (India Post, data.gov.in)',
        url: 'https://www.data.gov.in/catalog/all-india-pincode-directory',
        licence: 'Government Open Data License – India (GODL)',
        retrieved: today,
        used: 'Post office names in Delhi, Gurugram, Faridabad, Ghaziabad and Gautam Buddha Nagar districts',
      }
    : undefined,
})

const out = join(root, 'src/lib/localities/ncr-localities.json')
writeFileSync(out, JSON.stringify(dataset, null, 2) + '\n')
const byCity = Object.groupBy(dataset.localities, (l) => l.city)
console.log(
  `Wrote ${dataset.localities.length} localities to ${out}:`,
  Object.entries(byCity)
    .map(([c, l]) => `${c} ${l?.length}`)
    .join(', '),
)
