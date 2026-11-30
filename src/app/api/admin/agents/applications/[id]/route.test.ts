import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({
  db: null as any,
  user: null as any,
  auth: 'admin' as 'admin' | 'no-mfa' | 'signed-out',
}))
vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () => {
    if (state.auth === 'signed-out')
      return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
    if (state.auth === 'no-mfa')
      return { ok: false, response: NextResponse.json({ error: 'MFA verification required.' }, { status: 403 }) }
    return {
      ok: true,
      userId: 'admin-1',
      role: 'admin',
      isAdmin: true,
      admin: state.db.client,
      supabase: state.user.client,
    }
  },
}))

import { PATCH } from './route'

const ID = '7d2f4b1a-3c5e-4f6a-8b9c-0d1e2f3a4b5c'
const setup = (rpc: { data?: unknown; error?: unknown } = { data: 'approved' }) => {
  state.db = fakeSupabase(() => ({}))
  state.user = fakeSupabase((c) => (c.op === 'rpc' ? rpc : {}))
}
const patch = async (body: unknown, id = ID) => {
  const res = await PATCH(
    new NextRequest(`http://test/api/admin/agents/applications/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    { params: { id } },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.auth = 'admin'
  setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('PATCH /api/admin/agents/applications/:id (T8.4)', () => {
  it("approves through the database function with the ADMIN'S OWN client and writes the audit log", async () => {
    const { status, body } = await patch({ approve: true })
    expect(status).toBe(200)
    expect(body).toEqual({ ok: true, status: 'approved' })
    const [call] = state.user.where('review_agent_application', 'rpc')
    expect(call.payload).toEqual({ p_application_id: ID, p_approve: true, p_rejection_reason: null })
    expect(state.db.where('review_agent_application', 'rpc')).toHaveLength(0) // never the service role
    expect(state.db.where('admin_audit_log', 'insert')[0].payload).toMatchObject({
      action: 'agent_application.approve',
      entity_id: ID,
    })
  })

  it('rejects with a reason', async () => {
    setup({ data: 'rejected' })
    expect((await patch({ approve: false, reason: 'No experience yet' })).status).toBe(200)
    expect(state.user.where('review_agent_application', 'rpc')[0].payload.p_rejection_reason).toBe('No experience yet')
    expect(state.db.where('admin_audit_log', 'insert')[0].payload.action).toBe('agent_application.reject')
  })

  it.each([
    ['P0002', 404],
    ['HS409', 409],
    ['42501', 403],
    ['XX000', 500],
  ])('maps database error %s to %i and logs nothing', async (code, http) => {
    setup({ error: { code } })
    expect((await patch({ approve: true })).status).toBe(http)
    expect(state.db.where('admin_audit_log', 'insert')).toHaveLength(0)
  })

  it.each([
    ['no-mfa', 403],
    ['signed-out', 401],
  ] as const)('%s → %i, nothing called', async (auth, http) => {
    state.auth = auth
    expect((await patch({ approve: true })).status).toBe(http)
    expect(state.user.calls).toHaveLength(0)
  })

  it('validates the id and the body', async () => {
    expect((await patch({ approve: true }, 'nope')).status).toBe(400)
    expect((await patch({ approve: 'yes' })).status).toBe(400)
    expect(state.user.calls).toHaveLength(0)
  })
})
