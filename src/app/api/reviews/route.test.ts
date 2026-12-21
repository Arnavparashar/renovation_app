import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ admin: null as any, server: null as any }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server?.client ?? {} }))

import { GET, POST } from './route'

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

describe('POST /api/reviews (T6.7b: every new or edited review waits for admin approval)', () => {
  const BOOKING = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'
  const REQUEST = '5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d'
  const post = (body: unknown) =>
    POST(new NextRequest('http://test/api/reviews', { method: 'POST', body: JSON.stringify(body) }))

  it('saves a project review as unpublished (also when it edits an existing one)', async () => {
    state.server = fakeSupabase(() => ({}), { id: 'h1' })
    state.admin = fakeSupabase((c: Call) => {
      if (c.table === 'bookings') return { data: { id: BOOKING, contractor_id: null, status: 'completed' } }
      if (c.table === 'reviews' && c.op === 'upsert') return { data: { id: 'r1' } }
      return {}
    })
    const res = await post({ booking_id: BOOKING, rating: 5, comment: 'Great work' })
    expect(res.status).toBe(201)
    expect(state.admin.where('reviews', 'upsert')[0].payload).toMatchObject({ booking_id: BOOKING, published: false })
  })

  it('saves a maintenance review as unpublished', async () => {
    state.server = fakeSupabase(() => ({}), { id: 'h1' })
    state.admin = fakeSupabase((c: Call) => {
      if (c.table === 'maintenance_requests') return { data: { id: REQUEST, status: 'completed' } }
      if (c.table === 'reviews' && c.op === 'upsert') return { data: { id: 'r2' } }
      return {}
    })
    const res = await post({ maintenance_request_id: REQUEST, rating: 4 })
    expect(res.status).toBe(201)
    expect(state.admin.where('reviews', 'upsert')[0].payload).toMatchObject({
      maintenance_request_id: REQUEST,
      published: false,
    })
  })
})
