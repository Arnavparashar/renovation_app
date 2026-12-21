import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeSupabase } from '@/test/fake-supabase'

// Route-level check for S-02 / T2.8: the admin branch needs an MFA-verified session.
const state = vi.hoisted(() => ({ server: null as any, admin: null as any }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => state.server.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))

import { GET, POST } from './route'

const BOOKING = '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70'

/** `ownsBooking`: whether the bookings lookup (homeowner path) finds a row. */
const setup = (role: string, aal: 'aal1' | 'aal2', ownsBooking = false) => {
  state.server = fakeSupabase(() => ({}), { id: 'u1' }, aal)
  state.admin = fakeSupabase((c) => {
    if (c.table === 'user_profiles') return { data: { role } }
    if (c.table === 'bookings') return { data: ownsBooking ? { id: BOOKING } : null }
    if (c.table === 'project_messages' && c.op === 'select') return { data: [{ id: 'm1' }] }
    if (c.table === 'project_messages' && c.op === 'insert') return { data: { id: 'm2' } }
    return {}
  })
}

const get = () => GET(new NextRequest(`http://test/api/project-messages?booking_id=${BOOKING}`))
const post = (body: unknown) =>
  POST(new NextRequest('http://test/api/project-messages', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('/api/project-messages admin access', () => {
  it('an MFA-verified admin can read any project thread', async () => {
    setup('admin', 'aal2')
    expect((await get()).status).toBe(200)
    expect(state.admin.where('bookings')).toHaveLength(0) // no ownership check needed
  })

  it('an admin with a password-only session is treated as a normal user (403 on a project they do not own)', async () => {
    setup('admin', 'aal1')
    expect((await get()).status).toBe(403)
    expect(state.admin.where('project_messages')).toHaveLength(0)
  })

  it('an aal1 admin cannot post as Renozo', async () => {
    setup('admin', 'aal1')
    expect((await post({ booking_id: BOOKING, body: 'hi' })).status).toBe(403)
    expect(state.admin.where('project_messages', 'insert')).toHaveLength(0)
  })

  it('an MFA-verified admin posts as Renozo', async () => {
    setup('admin', 'aal2')
    expect((await post({ booking_id: BOOKING, body: 'hi' })).status).toBe(201)
    expect(state.admin.where('project_messages', 'insert')[0].payload).toMatchObject({ sender: 'homeserve' })
  })

  it('the homeowner who owns the project can read and post as homeowner', async () => {
    setup('homeowner', 'aal1', true)
    expect((await get()).status).toBe(200)
    expect((await post({ booking_id: BOOKING, body: 'hi' })).status).toBe(201)
    expect(state.admin.where('project_messages', 'insert')[0].payload).toMatchObject({ sender: 'homeowner' })
  })
})

describe('/api/project-messages paging', () => {
  it('asks for the newest page but returns it oldest first', async () => {
    setup('admin', 'aal2')
    state.admin = fakeSupabase((c) => {
      if (c.table === 'user_profiles') return { data: { role: 'admin' } }
      if (c.table === 'project_messages' && c.op === 'select') return { data: [{ id: 'newest' }, { id: 'older' }] }
      return {}
    })
    expect(await (await get()).json()).toEqual([{ id: 'older' }, { id: 'newest' }])
  })
})
