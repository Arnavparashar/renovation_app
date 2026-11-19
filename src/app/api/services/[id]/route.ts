import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid, parseBody, serviceUpdateSchema } from '@/lib/validations/api'

interface RouteContext {
  params: Promise<{ id: string }>
}

// GET /api/services/[id]
export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params
  const adminSupabase = createAdminClient()
  const { data: service, error } = await adminSupabase.from('services').select('*').eq('id', id).single()
  if (error || !service) return NextResponse.json({ error: 'Service not found' }, { status: 404 })
  return NextResponse.json({ service })
}

// PATCH /api/services/[id] — admin updates a service
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  const { requireAdminApi } = await import('@/lib/api-auth')
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { admin: adminSupabase } = auth

  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = await parseBody(request, serviceUpdateSchema)
  if (!parsed.ok) return parsed.response
  const updates = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined))

  const { data, error } = await adminSupabase.from('services').update(updates).eq('id', id).select().single()
  if (error) {
    console.error('[services/update]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not update the service' }, { status: 500 })
  }
  return NextResponse.json({ service: data })
}

// DELETE /api/services/[id] — admin soft-deletes (marks inactive)
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params
  const { requireAdminApi } = await import('@/lib/api-auth')
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { admin: adminSupabase } = auth

  const { error } = await adminSupabase.from('services').update({ is_active: false }).eq('id', id)
  if (error) {
    console.error('[services/delete]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not deactivate the service' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
