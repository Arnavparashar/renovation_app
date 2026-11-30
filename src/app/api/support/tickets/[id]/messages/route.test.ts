import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Call } from '@/test/fake-supabase'
import { bearerCaller } from '@/test/token-auth'

const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))
const token = vi.hoisted(() => ({ auth: null as unknown }))
vi.mock('@/lib/supabase/request-auth', async (importActual) =>
  (await import('@/test/token-auth')).tokenAuthMock(token, await importActual()),
)

import { POST } from './route'

const TICKET = 't1'

/** Ticket t1 belongs to `owner`; it only comes back when the lookup is scoped to that owner. */
const setup = (owner = 'h1', status = 'open', user: { id: string } | null = { id: 'h1' }) => {
  state.server = fakeSupabase(() => ({}), user)
  state.admin = fakeSupabase((c: Call) => {
    if (c.table === 'support_tickets' && c.op === 'select') {
      const scopedTo = c.filters.find(([k, col]) => k === 'eq' && col === 'user_id')?.[2]
      return { data: scopedTo === owner ? { id: TICKET, status } : null }
    }
    return {}
  })
}

const reply = async (body: unknown = { body: 'Any update on this?' }) => {
  const res = await POST(
    new Request(`http://test/api/support/tickets/${TICKET}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: { id: TICKET } },
  )
  return { status: res.status, body: await res.json() }
}

describe('POST /api/support/tickets/[id]/messages (cookie session, unchanged)', () => {
  it('the owner adds a message to their ticket', async () => {
    setup()
    expect((await reply()).status).toBe(200)
    expect(state.admin.where('support_ticket_messages', 'insert')).toHaveLength(1)
  })

  it("someone else's ticket is not found and nothing is written", async () => {
    setup('h1', 'open', { id: 'h2' })
    expect((await reply()).status).toBe(404)
    expect(state.admin.where('support_ticket_messages', 'insert')).toHaveLength(0)
  })

  it('requires a signed-in user', async () => {
    setup('h1', 'open', null)
    expect((await reply()).status).toBe(401)
    expect(state.admin.calls).toHaveLength(0)
  })
})

describe('POST /api/support/tickets/[id]/messages: mobile token callers (T8.3b)', () => {
  afterEach(() => {
    token.auth = null
  })

  it("a token user cannot post to (or reopen) another user's ticket", async () => {
    setup('h1', 'closed')
    token.auth = bearerCaller('token-intruder', state.server.client)
    expect((await reply()).status).toBe(404)
    expect(state.admin.filterValue(state.admin.where('support_tickets')[0], 'eq', 'user_id')).toBe('token-intruder')
    expect(state.admin.where('support_ticket_messages', 'insert')).toHaveLength(0)
    expect(state.admin.where('support_tickets', 'update')).toHaveLength(0)
  })

  it('the owner using a token adds a message and reopens a closed ticket', async () => {
    setup('h1', 'closed')
    token.auth = bearerCaller('h1', state.server.client)
    expect((await reply()).status).toBe(200)
    expect(state.admin.where('support_ticket_messages', 'insert')[0].payload).toMatchObject({
      ticket_id: TICKET,
      sender_role: 'customer',
    })
    expect(state.admin.where('support_tickets', 'update')[0].payload).toEqual({ status: 'open' })
  })

  it('a rejected token gets 401 and touches nothing', async () => {
    setup()
    token.auth = { kind: 'invalid', reason: 'rejected' }
    expect((await reply()).status).toBe(401)
    expect(state.admin.calls).toHaveLength(0)
  })
})
