import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
const mail = vi.hoisted(() => ({ sendRawEmail: vi.fn() }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => state.server.client }))
vi.mock('next/headers', () => ({ cookies: () => ({ getAll: () => [], set: () => {} }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
vi.mock('@/lib/notifications', () => mail)
const bearer = vi.hoisted(() => ({ result: { kind: 'none' } as unknown, calls: 0 }))
// Bearer requests get a canned result; requests without the header run the REAL helper, so the
// cookie path (this route's own cookie client, mocked via @supabase/ssr above) is exercised.
vi.mock('@/lib/supabase/request-auth', async (importActual) => {
  const actual = await importActual<typeof import('@/lib/supabase/request-auth')>()
  return {
    ...actual,
    authenticateRequest: async (req: { headers: Headers }, opts?: Parameters<typeof actual.authenticateRequest>[1]) => {
      if (req?.headers.get('authorization') === null) return actual.authenticateRequest(req, opts)
      bearer.calls++
      return bearer.result
    },
  }
})

import { POST } from './route'

const lead = {
  city: 'Noida',
  locality: 'Sector 62',
  propertyType: '3BHK',
  scope: ['kitchen'],
  fullName: 'Asha Verma',
  mobile: '9876543210',
}

const post = async (body: unknown) => {
  const res = await POST(
    new NextRequest('http://test/api/renovation-requests', { method: 'POST', body: JSON.stringify(body) }),
  )
  return { status: res.status, body: await res.json() }
}

const env = { ...process.env }
beforeEach(() => {
  mail.sendRawEmail.mockReset()
  state.server = fakeSupabase(() => ({}), null)
  state.admin = fakeSupabase((c) =>
    c.table === 'renovation_requests' && c.op === 'insert' ? { data: { id: 'lead-1', request_number: 'REQ-1' } } : {},
  )
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  process.env = { ...env }
})

describe('POST /api/renovation-requests (T4.1 new-lead email)', () => {
  it('saves the lead and emails the leads inbox', async () => {
    process.env.LEADS_NOTIFY_EMAIL = 'leads@homeserve.example'
    const { status, body } = await post(lead)
    expect(status).toBe(200)
    expect(body).toMatchObject({ success: true, requestNumber: 'REQ-1' })
    expect(mail.sendRawEmail).toHaveBeenCalledTimes(1)
    expect(mail.sendRawEmail.mock.calls[0][0]).toBe('leads@homeserve.example')
  })

  it('still succeeds when the email fails', async () => {
    process.env.LEADS_NOTIFY_EMAIL = 'leads@homeserve.example'
    mail.sendRawEmail.mockRejectedValue(new Error('provider down'))
    expect((await post(lead)).status).toBe(200)
  })

  it('still succeeds (and sends nothing) when LEADS_NOTIFY_EMAIL is not set', async () => {
    delete process.env.LEADS_NOTIFY_EMAIL
    expect((await post(lead)).status).toBe(200)
    expect(mail.sendRawEmail).not.toHaveBeenCalled()
  })

  it('does not email for an invalid submission', async () => {
    process.env.LEADS_NOTIFY_EMAIL = 'leads@homeserve.example'
    expect((await post({ ...lead, scope: [] })).status).toBe(400)
    expect(mail.sendRawEmail).not.toHaveBeenCalled()
  })
})

describe('POST /api/renovation-requests: mobile bearer token (T8.3)', () => {
  const postWith = async (authorization: string) => {
    const res = await POST(
      new NextRequest('http://test/api/renovation-requests', {
        method: 'POST',
        body: JSON.stringify(lead),
        headers: { authorization },
      }),
    )
    return { status: res.status, body: await res.json() }
  }
  beforeEach(() => {
    bearer.calls = 0
  })

  it('a verified token links the lead to that user', async () => {
    bearer.result = { kind: 'user', via: 'bearer', user: { id: 'app-user-1' } }
    expect((await postWith('Bearer good')).status).toBe(200)
    expect(state.admin.where('renovation_requests', 'insert')[0].payload).toMatchObject({ user_id: 'app-user-1' })
  })

  it('a rejected token is a 401 and nothing is saved (never an anonymous lead)', async () => {
    bearer.result = { kind: 'invalid', reason: 'rejected' }
    const { status } = await postWith('Bearer forged')
    expect(status).toBe(401)
    expect(state.admin.where('renovation_requests', 'insert')).toHaveLength(0)
    expect(mail.sendRawEmail).not.toHaveBeenCalled()
  })

  it('without an Authorization header the cookie path is used, as before', async () => {
    expect((await post(lead)).status).toBe(200)
    expect(bearer.calls).toBe(0)
    expect(state.admin.where('renovation_requests', 'insert')[0].payload).toMatchObject({ user_id: null })
  })
})

describe('POST /api/renovation-requests: finish tier (T6.7a, column estimate_quality)', () => {
  it('saves the tier in estimate_quality', async () => {
    const { status } = await post({ ...lead, estimateLow: 100000, estimateHigh: 150000, estimateQuality: 'Premium' })
    expect(status).toBe(200)
    const [insert] = state.admin.where('renovation_requests', 'insert')
    expect(insert.payload).toMatchObject({ estimate_quality: 'Premium', estimate_low: 100000, estimate_high: 150000 })
  })

  it('saves null when no tier is sent', async () => {
    expect((await post(lead)).status).toBe(200)
    expect(state.admin.where('renovation_requests', 'insert')[0].payload).toMatchObject({ estimate_quality: null })
  })

  it('rejects an unknown tier with 400 and saves nothing', async () => {
    const { status, body } = await post({ ...lead, estimateQuality: 'Ultra' })
    expect(status).toBe(400)
    expect(body.error).toBe('Unknown finish tier')
    expect(state.admin.where('renovation_requests', 'insert')).toHaveLength(0)
  })
})
