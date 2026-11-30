/**
 * T8.4 integration tests: the admin agent routes with REAL tokens against a LOCAL stack
 * (see src/test/local-supabase.ts). Restores the seed rows it changes, so it can be re-run.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { IT_ENABLED, adminWithMfa, serviceClient, signIn, useLocalStackEnv } from '@/test/local-supabase'

const headerState = vi.hoisted(() => ({ authorization: null as string | null }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(headerState.authorization ? { authorization: headerState.authorization } : {}),
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}))

import { PATCH as decide } from './applications/[id]/route'
import { POST as createCommission } from './commissions/route'
import { PATCH as editCommission } from './commissions/[id]/route'

const APPLICANT = 'f0000000-0000-4000-8000-000000000003'
const AGENT2 = 'f0000000-0000-4000-8000-000000000002'
const AGENT2_LEAD = '10000000-0000-4000-8000-000000000012'

const json = (body: unknown, method = 'PATCH') =>
  new NextRequest('http://test/x', { method, body: JSON.stringify(body) })

describe.skipIf(!IT_ENABLED)('admin agent routes against the local Supabase (T8.4)', () => {
  let adminToken: string
  let adminAal1: string
  let homeownerToken: string
  let cleanupMfa: () => Promise<void>
  let applicationId: string
  let commissionId: string | undefined
  const service = IT_ENABLED ? serviceClient() : (null as never)

  beforeAll(async () => {
    useLocalStackEnv()
    const a = await adminWithMfa()
    adminToken = a.token
    adminAal1 = a.aal1Token
    cleanupMfa = a.cleanup
    homeownerToken = (await signIn('homeowner@example.test')).token
    const { data } = await service.from('agent_applications').select('id').eq('user_id', APPLICANT).single()
    applicationId = data!.id
  })

  afterAll(async () => {
    // Restore the seed: applicant pending + homeowner again; remove the commission we created.
    if (commissionId) await service.from('agent_commissions').delete().eq('id', commissionId)
    await service
      .from('agent_applications')
      .update({ status: 'pending', reviewed_by: null, reviewed_at: null, rejection_reason: null })
      .eq('id', applicationId)
    await service.from('user_profiles').update({ role: 'homeowner' }).eq('user_id', APPLICANT)
    await cleanupMfa?.()
  })

  it('a homeowner token and an admin without MFA cannot decide', async () => {
    headerState.authorization = `Bearer ${homeownerToken}`
    expect((await decide(json({ approve: true }), { params: { id: applicationId } })).status).toBe(403)
    headerState.authorization = `Bearer ${adminAal1}`
    expect((await decide(json({ approve: true }), { params: { id: applicationId } })).status).toBe(403)
    const { data } = await service.from('agent_applications').select('status').eq('id', applicationId).single()
    expect(data!.status).toBe('pending')
  })

  it('the MFA admin approves: the applicant becomes an agent; a second decision is a 409', async () => {
    headerState.authorization = `Bearer ${adminToken}`
    const res = await decide(json({ approve: true }), { params: { id: applicationId } })
    expect(res.status).toBe(200)
    const { data: p } = await service.from('user_profiles').select('role').eq('user_id', APPLICANT).single()
    expect(p!.role).toBe('agent')
    const again = await decide(json({ approve: false }), { params: { id: applicationId } })
    expect(again.status).toBe(409)
    const { data: log } = await service
      .from('admin_audit_log')
      .select('action')
      .eq('entity_id', applicationId)
      .eq('action', 'agent_application.approve')
    expect(log!.length).toBeGreaterThan(0)
  })

  it('creates a commission (warning outside the range) that the agent then sees in the app', async () => {
    headerState.authorization = `Bearer ${adminToken}`
    const res = await createCommission(json({ renovation_request_id: AGENT2_LEAD, amount: 4000 }, 'POST'))
    expect(res.status).toBe(201)
    const body = await res.json()
    commissionId = body.commission.id
    expect(body.commission.agent_id).toBe(AGENT2)
    expect(body.warning).toMatch(/outside/)

    const agent2 = await signIn('agent2@example.test')
    const { data } = await agent2.c.rpc('get_agent_referrals')
    expect(Number(data![0].commission_amount)).toBe(4000)
    expect(data![0].commission_status).toBe('pending')
  })

  it('approve → paid; a paid commission is final', async () => {
    headerState.authorization = `Bearer ${adminToken}`
    const params = { params: { id: commissionId! } }
    expect((await editCommission(json({ amount: 7500, status: 'approved' }), params)).status).toBe(200)
    expect((await editCommission(json({ status: 'paid' }), params)).status).toBe(200)
    expect((await editCommission(json({ amount: 9000 }), params)).status).toBe(409)
    const { data } = await service
      .from('agent_commissions')
      .select('amount, status, paid_at')
      .eq('id', commissionId!)
      .single()
    expect(Number(data!.amount)).toBe(7500)
    expect(data!.status).toBe('paid')
    expect(data!.paid_at).not.toBeNull()
  })
})

describe.runIf(!IT_ENABLED)('admin agent routes integration', () => {
  it.skip('skipped: set RENOZO_IT_* to a LOCAL Supabase stack to run them', () => {})
})
