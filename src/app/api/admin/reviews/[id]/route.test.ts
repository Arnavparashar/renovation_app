import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any, auth: 'admin' as 'admin' | 'no-mfa' | 'signed-out' }))
vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () => {
    if (state.auth === 'signed-out')
      return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
    if (state.auth === 'no-mfa')
      return { ok: false, response: NextResponse.json({ error: 'MFA verification required.' }, { status: 403 }) }
    return { ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }
  },
}))

import { PATCH } from './route'

const ID = '7d2f4b1a-3c5e-4f6a-8b9c-0d1e2f3a4b5c'
const setup = (review: object | null) => {
  state.db = fakeSupabase((c) => (c.table === 'reviews' && c.op === 'select' ? { data: review } : {}))
}
const patch = async (body: unknown, id = ID) => {
  const res = await PATCH(
    new NextRequest(`http://test/api/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  )
  return { status: res.status, body: await res.json() }
}
const unpublished = { id: ID, published: false, rating: 5, subject_type: 'project' }

beforeEach(() => {
  state.auth = 'admin'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('PATCH /api/admin/reviews/:id (review moderation, T6.7b)', () => {
  it('publishes a review and writes the audit log', async () => {
    setup(unpublished)
    const { status, body } = await patch({ published: true })
    expect(status).toBe(200)
    expect(body).toEqual({ ok: true, published: true, changed: true })
    const [u] = state.db.where('reviews', 'update')
    expect(u.payload).toEqual({ published: true })
    expect(state.db.filterValue(u, 'eq', 'id')).toBe(ID)
    expect(state.db.where('admin_audit_log', 'insert')[0].payload).toMatchObject({
      actor_id: 'admin-1',
      action: 'review.publish',
      entity_type: 'review',
      entity_id: ID,
    })
  })

  it('unpublishes a published review', async () => {
    setup({ ...unpublished, published: true })
    const { status } = await patch({ published: false })
    expect(status).toBe(200)
    expect(state.db.where('reviews', 'update')[0].payload).toEqual({ published: false })
    expect(state.db.where('admin_audit_log', 'insert')[0].payload.action).toBe('review.unpublish')
  })

  it('changes nothing when the review already has that state', async () => {
    setup({ ...unpublished, published: true })
    const { status, body } = await patch({ published: true })
    expect(status).toBe(200)
    expect(body.changed).toBe(false)
    expect(state.db.where('reviews', 'update')).toHaveLength(0)
    expect(state.db.where('admin_audit_log')).toHaveLength(0)
  })

  it('returns 404 for an unknown review', async () => {
    setup(null)
    expect((await patch({ published: true })).status).toBe(404)
    expect(state.db.where('reviews', 'update')).toHaveLength(0)
  })

  it.each([
    ['no body', null],
    ['a string', { published: 'yes' }],
    ['missing field', {}],
    ['extra fields', { published: true, rating: 1 }],
  ])('rejects %s with 400', async (_l, body) => {
    setup(unpublished)
    expect((await patch(body)).status).toBe(400)
    expect(state.db.where('reviews', 'update')).toHaveLength(0)
  })

  it('rejects a malformed id with 400', async () => {
    setup(unpublished)
    expect((await patch({ published: true }, 'not-a-uuid')).status).toBe(400)
  })

  it.each([
    ['signed out', 'signed-out', 401],
    ['an admin without MFA (or a non-admin)', 'no-mfa', 403],
  ] as const)('refuses %s', async (_l, auth, code) => {
    setup(unpublished)
    state.auth = auth
    expect((await patch({ published: true })).status).toBe(code)
    expect(state.db.where('reviews', 'update')).toHaveLength(0)
  })
})
