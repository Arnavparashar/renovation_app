import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'

// The route builds its own cookie-based client; replace it with a fake.
const state = vi.hoisted(() => ({ db: null as any }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => state.db.client }))
vi.mock('next/headers', () => ({ cookies: () => ({ getAll: () => [], set: () => {} }) }))

import { PATCH } from './route'

const ID = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

interface Opts {
  role?: string
  aal?: 'aal1' | 'aal2'
  owner?: boolean
  /** Whether the conditional UPDATE matches (i.e. the quotation is still in an allowed status). */
  matches?: boolean
}
const setup = ({ role = 'homeowner', aal = 'aal1', owner = true, matches = true }: Opts = {}) => {
  state.db = fakeSupabase(
    (c: Call) => {
      if (c.table === 'user_profiles') return { data: { role } }
      if (c.table === 'quotations' && c.op === 'select') return { data: { request_id: 'r1' } }
      if (c.table === 'renovation_requests') return { data: { user_id: owner ? 'u1' : 'someone-else' } }
      if (c.table === 'quotations' && c.op === 'update')
        return { data: matches ? { id: ID, status: c.payload.status } : null }
      return {}
    },
    { id: 'u1' },
    aal,
  )
}

const patch = async (body: unknown) => {
  const res = await PATCH(
    new NextRequest(`http://test/api/quotations/${ID}`, { method: 'PATCH', body: JSON.stringify(body) }),
    {
      params: Promise.resolve({ id: ID }),
    },
  )
  return { status: res.status, body: await res.json() }
}
const theUpdate = () => state.db.where('quotations', 'update')[0]

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('PATCH /api/quotations/[id] (T2.9)', () => {
  it('never accepts through PATCH (accept has its own endpoint)', async () => {
    setup({ role: 'admin', aal: 'aal2' })
    const { status, body } = await patch({ status: 'accepted' })
    expect(status).toBe(400)
    expect(body.error).toMatch(/\/accept/)
    expect(state.db.calls).toHaveLength(0)
  })

  it('lets the owner reject only while the quotation is sent or viewed (one conditional update)', async () => {
    setup()
    const { status } = await patch({ status: 'rejected', rejection_reason: 'Over budget' })
    expect(status).toBe(200)
    const u = theUpdate()
    expect(u.payload).toMatchObject({ status: 'rejected', rejection_reason: 'Over budget' })
    expect(state.db.filterValue(u, 'in', 'status')).toEqual(['sent', 'viewed'])
  })

  it('returns 409 when the quotation has already moved on (e.g. accepted)', async () => {
    setup({ matches: false })
    const { status, body } = await patch({ status: 'rejected' })
    expect(status).toBe(409)
    expect(body.error).toMatch(/no longer be changed/)
  })

  it('does not let a customer send a quotation', async () => {
    setup()
    expect((await patch({ status: 'sent' })).status).toBe(403)
    expect(state.db.where('quotations', 'update')).toHaveLength(0)
  })

  it('hides other people’s quotations', async () => {
    setup({ owner: false })
    expect((await patch({ status: 'rejected' })).status).toBe(404)
    expect(state.db.where('quotations', 'update')).toHaveLength(0)
  })

  it('lets an MFA-verified admin send a draft or a revised quotation', async () => {
    setup({ role: 'admin', aal: 'aal2' })
    expect((await patch({ status: 'sent' })).status).toBe(200)
    const u = theUpdate()
    expect(u.payload).toMatchObject({ status: 'sent', sent_at: expect.any(String) })
    expect(state.db.filterValue(u, 'in', 'status')).toEqual(['draft', 'revision_requested'])
  })

  it('treats an admin without MFA as a customer', async () => {
    setup({ role: 'admin', aal: 'aal1', owner: false })
    expect((await patch({ status: 'sent' })).status).toBe(403)
  })
})
