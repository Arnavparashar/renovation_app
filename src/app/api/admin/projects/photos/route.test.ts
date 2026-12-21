import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'

const state = vi.hoisted(() => ({ db: null as any, upload: null as any }))
vi.mock('@/lib/api-auth', () => ({
  requireAdminApi: async () => ({ ok: true, userId: 'admin-1', role: 'admin', isAdmin: true, admin: state.db.client }),
}))

import { POST } from './route'

const BOOKING = '7d2f4b1a-3c5e-4f6a-8b9c-0d1e2f3a4b5c'
const UPDATE = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
// 8-byte PNG signature is all looksLikeImage() checks
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])

const setup = () => {
  state.upload = vi.fn(async () => ({ error: null }))
  const db = fakeSupabase((c) => {
    if (c.table === 'bookings' && c.op === 'select') return { data: { id: BOOKING } }
    if (c.table === 'project_photos' && c.op === 'insert') return { data: { id: 'photo-1' } }
  })
  db.client.storage = {
    from: () => ({
      upload: state.upload,
      remove: async () => ({ error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: 'https://signed.example/x' } }),
    }),
  }
  state.db = db
}

const post = async (fields: Record<string, string>) => {
  const form = new FormData()
  form.set('booking_id', BOOKING)
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  form.append('files', new File([PNG], 'site.png', { type: 'image/png' }))
  const res = await POST(new Request('http://test/api/admin/projects/photos', { method: 'POST', body: form }))
  return { status: res.status, body: await res.json() }
}

beforeEach(setup)

describe('POST /api/admin/projects/photos: update_id', () => {
  it('rejects an update_id that is not a UUID before touching the database or storage', async () => {
    const { status, body } = await post({ update_id: "x'; drop table project_photos;--" })

    expect(status).toBe(400)
    expect(body.error).toMatch(/update_id/)
    expect(state.db.calls).toHaveLength(0)
    expect(state.upload).not.toHaveBeenCalled()
  })

  it('stores a valid update_id with the photo row', async () => {
    const { status } = await post({ update_id: UPDATE })

    expect(status).toBe(201)
    expect(state.db.where('project_photos', 'insert')[0].payload).toMatchObject({
      booking_id: BOOKING,
      update_id: UPDATE,
    })
  })

  it('still accepts a photo with no update_id (stored as null)', async () => {
    const { status } = await post({})

    expect(status).toBe(201)
    expect(state.db.where('project_photos', 'insert')[0].payload.update_id).toBeNull()
  })
})
