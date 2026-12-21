import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Responder } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ admin: null as any }))

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.admin.client }))

import { GET } from './route'

const id = '11111111-1111-4111-8111-111111111111'
const publicRow = {
  id,
  category: 'Modular Kitchen',
  name: 'Kitchen',
  description: 'Full kitchen',
  base_price: 200000,
  price_unit: 'fixed',
  min_duration_hours: 1,
  max_duration_hours: 8,
  image_url: null,
}

const setup = (active: boolean) => {
  // Like the database: the row only matches when the query filters on is_active = true and the service is active.
  const responder: Responder = (c) => {
    const wantsActive = state.admin.filterValue(c, 'eq', 'is_active') === true
    return active || !wantsActive ? { data: publicRow } : { error: { code: 'PGRST116' } }
  }
  state.admin = fakeSupabase(responder, null)
}

const get = async () => {
  const res = await GET(new Request(`http://test/api/services/${id}`) as any, { params: Promise.resolve({ id }) })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => setup(true))

describe('GET /api/services/[id]', () => {
  it('returns an active service with only the public columns (no select *)', async () => {
    const { status, body } = await get()

    expect(status).toBe(200)
    expect(body.service).toEqual(publicRow)
    const [call] = state.admin.where('services', 'select')
    expect(call.columns).toBeDefined()
    expect(call.columns).not.toBe('*')
    expect(call.columns).not.toMatch(/is_active|sort_order|created_at/)
    expect(state.admin.filterValue(call, 'eq', 'id')).toBe(id)
    expect(state.admin.filterValue(call, 'eq', 'is_active')).toBe(true)
  })

  it('returns 404 for an inactive service', async () => {
    setup(false)
    const { status, body } = await get()

    expect(status).toBe(404)
    expect(body.error).toBe('Service not found')
  })
})
