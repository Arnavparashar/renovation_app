import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ admin: null as any }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import { GET } from './route'

describe('GET /api/reviews (public testimonials source)', () => {
  it('returns only published reviews, with the reviewer reduced to a first name, and is cacheable', async () => {
    state.admin = fakeSupabase((c: Call) => {
      if (c.table === 'reviews')
        return {
          data: [
            {
              id: 'r1',
              rating: 5,
              comment: 'Great',
              subject_type: 'project',
              created_at: '2026-01-01',
              homeowner_id: 'h1',
            },
          ],
        }
      if (c.table === 'user_profiles') return { data: [{ user_id: 'h1', full_name: 'Asha Verma' }] }
      return {}
    })
    const res = await GET(new NextRequest('http://test/api/reviews'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.reviews).toEqual([
      { id: 'r1', rating: 5, comment: 'Great', subject_type: 'project', created_at: '2026-01-01', reviewer: 'Asha' },
    ])
    const [q] = state.admin.where('reviews', 'select')
    expect(state.admin.filterValue(q, 'eq', 'published')).toBe(true)
    expect(res.headers.get('cache-control')).toContain('s-maxage=300')
  })
})
