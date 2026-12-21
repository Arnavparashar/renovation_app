/**
 * Bounds list queries. `?limit=` and `?offset=` are optional: without them a list returns at most
 * DEFAULT_LIST_LIMIT rows. Invalid values fall back to the defaults.
 */
export const DEFAULT_LIST_LIMIT = 200
export const MAX_LIST_LIMIT = 500

function positiveInt(raw: string | null): number | null {
  return raw && /^\d{1,9}$/.test(raw) ? Number(raw) : null
}

/** Inclusive row range, as Supabase's `.range(from, to)` expects. */
export function listRange(params: URLSearchParams): [from: number, to: number] {
  const limit = Math.min(positiveInt(params.get('limit')) || DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
  const from = positiveInt(params.get('offset')) ?? 0
  return [from, from + limit - 1]
}
