/**
 * T8.6 integration: the real admin erasure route erases a referral agent (real MFA admin token,
 * LOCAL stack). Uses a throwaway agent created here, so it never changes the seed accounts.
 */
import { randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { IT_ENABLED, adminWithMfa, serviceClient, useLocalStackEnv } from '@/test/local-supabase'

const headerState = vi.hoisted(() => ({ authorization: null as string | null }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(headerState.authorization ? { authorization: headerState.authorization } : {}),
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}))

import { POST } from './route'

describe.skipIf(!IT_ENABLED)('admin erasure of a referral agent (T8.6)', () => {
  const service = IT_ENABLED ? serviceClient() : (null as never)
  let cleanupMfa: () => Promise<void>
  let agentId: string
  let leadId: string
  let erasureId: string

  beforeAll(async () => {
    useLocalStackEnv()
    const a = await adminWithMfa()
    headerState.authorization = `Bearer ${a.token}`
    cleanupMfa = a.cleanup

    const email = `it-agent-${randomUUID().slice(0, 8)}@example.test`
    const { data: created, error } = await service.auth.admin.createUser({
      email,
      password: `X-${randomUUID()}`,
      email_confirm: true,
      user_metadata: { full_name: 'Throwaway Agent' },
    })
    if (error) throw error
    agentId = created.user.id
    await service
      .from('agent_applications')
      .insert({ user_id: agentId, full_name: 'Throwaway Agent', phone: '9111111111', status: 'approved' })
    await service.from('user_profiles').update({ role: 'agent', phone: '9111111111' }).eq('user_id', agentId)
    const { data: lead } = await service
      .from('renovation_requests')
      .insert({
        city: 'Noida',
        locality: 'Sector 18',
        property_type: '2BHK',
        full_name: 'Client Of Throwaway',
        mobile: '9222222222',
        referred_by_agent_id: agentId,
        client_contact_consent: true,
        client_contact_consent_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    leadId = lead!.id
    await service.from('agent_commissions').insert({ agent_id: agentId, renovation_request_id: leadId, amount: 6000 })
    const { data: er } = await service
      .from('erasure_requests')
      .insert({ user_id: agentId, email_at_request: email, name_at_request: 'Throwaway Agent', status: 'approved' })
      .select('id')
      .single()
    erasureId = er!.id
  })

  afterAll(async () => {
    await cleanupMfa?.()
  })

  it('erases the agent: application deleted, commission kept unlinked, lead kept unlinked', async () => {
    const res = await POST(
      new NextRequest(`http://test/api/admin/erasure?id=${erasureId}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'execute' }),
      }),
    )
    expect(res!.status).toBe(200)
    const body = await res!.json()
    expect(body.summary).toMatchObject({
      agent_application_deleted: true,
      agent_commissions_retained: 1,
      referred_leads_detached: 1,
    })

    const { count: apps } = await service
      .from('agent_applications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', agentId)
    expect(apps).toBe(0)
    const { data: com } = await service
      .from('agent_commissions')
      .select('agent_id, amount')
      .eq('renovation_request_id', leadId)
      .single()
    expect(com).toEqual({ agent_id: null, amount: 6000 })
    const { data: lead } = await service
      .from('renovation_requests')
      .select('referred_by_agent_id, full_name, client_contact_consent')
      .eq('id', leadId)
      .single()
    expect(lead).toEqual({ referred_by_agent_id: null, full_name: 'Client Of Throwaway', client_contact_consent: true })
    const { data: profile } = await service
      .from('user_profiles')
      .select('full_name, phone')
      .eq('user_id', agentId)
      .single()
    expect(profile).toEqual({ full_name: 'Deleted User', phone: null })
  })

  it('reports truthfully whether the login was deleted (no false audit entry)', async () => {
    const { data: auth } = await service.auth.admin.getUserById(agentId)
    const { data: log } = await service.from('erasure_audit_log').select('action').eq('request_id', erasureId)
    const actions = (log ?? []).map((l) => l.action)
    if (auth.user) {
      // The login could not be deleted (erasure_requests still references it): T8.7.
      expect(actions).toContain('auth_user_delete_failed')
      expect(actions).not.toContain('auth_user_deleted')
    } else {
      expect(actions).toContain('auth_user_deleted')
    }
  })
})

describe.runIf(!IT_ENABLED)('admin erasure integration', () => {
  it.skip('skipped: set RENOZO_IT_* to a LOCAL Supabase stack to run them', () => {})
})
