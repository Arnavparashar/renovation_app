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

import { POST } from './route'

const LEAD = '10000000-0000-4000-8000-000000000011'
const AGENT = 'f0000000-0000-4000-8000-000000000001'

const setup = (lead: object | null, insertError?: { code: string }) => {
  state.db = fakeSupabase((c: Call) => {
    if (c.table === 'renovation_requests') return { data: lead }
    if (c.table === 'agent_commissions' && c.op === 'insert')
      return insertError ? { error: insertError } : { data: { id: 'com-1', ...c.payload } }
    return {}
  })
}
const post = async (body: unknown) => {
  const res = await POST(
    new NextRequest('http://test/api/admin/agents/commissions', { method: 'POST', body: JSON.stringify(body) }),
  )
  return { status: res.status, body: await res.json() }
}
const referred = { id: LEAD, request_number: 'HSR-1', referred_by_agent_id: AGENT }

beforeEach(() => {
  state.auth = 'admin'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/admin/agents/commissions (T8.4)', () => {
  it("creates a fixed, pending commission for the lead's own referring agent, audit-logged", async () => {
    setup(referred)
    const { status, body } = await post({ renovation_request_id: LEAD, amount: 7500 })
    expect(status).toBe(201)
    expect(body.warning).toBeNull()
    expect(state.db.where('agent_commissions', 'insert')[0].payload).toMatchObject({
      agent_id: AGENT,
      renovation_request_id: LEAD,
      commission_type: 'fixed',
      amount: 7500,
      status: 'pending',
      created_by: 'admin-1',
    })
    expect(state.db.where('admin_audit_log', 'insert')[0].payload.action).toBe('agent_commission.create')
  })

  it('saves an amount outside ₹5,000–10,000 but returns a warning', async () => {
    setup(referred)
    const { status, body } = await post({ renovation_request_id: LEAD, amount: 4000 })
    expect(status).toBe(201)
    expect(body.warning).toMatch(/outside/)
  })

  it('never takes the agent from the request', async () => {
    setup(referred)
    expect((await post({ renovation_request_id: LEAD, amount: 7500, agent_id: 'someone' })).status).toBe(400)
    expect(state.db.calls).toHaveLength(0)
  })

  it('refuses a lead that no agent referred (422) or that does not exist (404)', async () => {
    setup({ ...referred, referred_by_agent_id: null })
    expect((await post({ renovation_request_id: LEAD, amount: 7500 })).status).toBe(422)
    setup(null)
    expect((await post({ renovation_request_id: LEAD, amount: 7500 })).status).toBe(404)
    expect(state.db.where('agent_commissions', 'insert')).toHaveLength(0)
  })

  it('a second commission for the same lead is a 409', async () => {
    setup(referred, { code: '23505' })
    expect((await post({ renovation_request_id: LEAD, amount: 7500 })).status).toBe(409)
    expect(state.db.where('admin_audit_log', 'insert')).toHaveLength(0)
  })

  it('rejects fractional, zero or huge amounts', async () => {
    setup(referred)
    for (const amount of [7500.5, 0, 1_000_000]) {
      expect((await post({ renovation_request_id: LEAD, amount })).status).toBe(400)
    }
  })

  it('needs an MFA admin', async () => {
    state.auth = 'no-mfa'
    setup(referred)
    expect((await post({ renovation_request_id: LEAD, amount: 7500 })).status).toBe(403)
    expect(state.db.calls).toHaveLength(0)
  })
})
