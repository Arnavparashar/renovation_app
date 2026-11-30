import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { fakeSupabase, type Call } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any, auth: 'admin' as 'admin' | 'no-mfa' }))
vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () =>
    state.auth === 'no-mfa'
      ? { ok: false, response: NextResponse.json({ error: 'MFA verification required.' }, { status: 403 }) }
      : { ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client, supabase: {} },
}))

import { PATCH } from './route'

const ID = '2b6f8c1e-4d3a-4e5f-9a8b-7c6d5e4f3a2b'

const setup = (current: { amount: number; status: string } | null, updated = true) => {
  state.db = fakeSupabase((c: Call) => {
    if (c.table === 'agent_commissions' && c.op === 'select') return { data: current && { id: ID, ...current } }
    if (c.table === 'agent_commissions' && c.op === 'update')
      return { data: updated ? { id: ID, amount: current?.amount, status: current?.status, ...c.payload } : null }
    return {}
  })
}
const patch = async (body: unknown) => {
  const res = await PATCH(
    new NextRequest(`http://test/api/admin/agents/commissions/${ID}`, { method: 'PATCH', body: JSON.stringify(body) }),
    { params: { id: ID } },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.auth = 'admin'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('PATCH /api/admin/agents/commissions/:id (T8.4)', () => {
  it('approves a pending commission: stamps approved_at, conditional on the status read, audit-logged', async () => {
    setup({ amount: 7500, status: 'pending' })
    const { status } = await patch({ status: 'approved' })
    expect(status).toBe(200)
    const [u] = state.db.where('agent_commissions', 'update')
    expect(u.payload).toMatchObject({ status: 'approved', cancelled_at: null })
    expect(typeof u.payload.approved_at).toBe('string')
    expect(state.db.filterValue(u, 'eq', 'status')).toBe('pending')
    expect(state.db.where('admin_audit_log', 'insert')[0].payload.details).toMatchObject({
      before: { status: 'pending' },
      after: { status: 'approved' },
    })
  })

  it('edits the amount with a warning outside the guide range', async () => {
    setup({ amount: 7500, status: 'pending' })
    const { status, body } = await patch({ amount: 20000 })
    expect(status).toBe(200)
    expect(body.warning).toMatch(/outside/)
  })

  it.each([
    [{ status: 'pending' }, 'paid'],
    [{ status: 'cancelled' }, 'paid'],
    [{ amount: 9000 }, 'paid'],
    [{ status: 'paid' }, 'pending'],
  ])('refuses %j when the commission is %s (409), nothing written', async (body, current) => {
    setup({ amount: 7500, status: current })
    expect((await patch(body)).status).toBe(409)
    expect(state.db.where('agent_commissions', 'update')).toHaveLength(0)
  })

  it('409 when another admin changed it in between', async () => {
    setup({ amount: 7500, status: 'pending' }, false)
    expect((await patch({ status: 'approved' })).status).toBe(409)
    expect(state.db.where('admin_audit_log', 'insert')).toHaveLength(0)
  })

  it('404 for an unknown commission; 400 for an empty change; 403 without MFA', async () => {
    setup(null)
    expect((await patch({ status: 'approved' })).status).toBe(404)
    setup({ amount: 7500, status: 'pending' })
    expect((await patch({})).status).toBe(400)
    state.auth = 'no-mfa'
    expect((await patch({ status: 'approved' })).status).toBe(403)
  })
})
