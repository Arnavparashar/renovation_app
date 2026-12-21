import { describe, expect, it } from 'vitest'
import { DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT, listRange } from './list-range'

const range = (query: string) => listRange(new URLSearchParams(query))

describe('listRange', () => {
  it('returns the default page when nothing is asked for', () => {
    expect(range('')).toEqual([0, DEFAULT_LIST_LIMIT - 1])
  })

  it('applies limit and offset', () => {
    expect(range('limit=20&offset=40')).toEqual([40, 59])
  })

  it('never returns more than the maximum', () => {
    expect(range('limit=100000')).toEqual([0, MAX_LIST_LIMIT - 1])
  })

  it('ignores invalid values', () => {
    for (const q of ['limit=0', 'limit=-5', 'limit=abc', 'limit=1.5', 'offset=-1', 'offset=x']) {
      expect(range(q)).toEqual([0, DEFAULT_LIST_LIMIT - 1])
    }
  })
})
