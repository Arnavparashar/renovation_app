import { NextRequest, NextResponse } from 'next/server'
import { requireAdminApi, requireAuthApi } from '@/lib/api-auth'
import { isUuid, leadUpdateSchema, parseBody } from '@/lib/validations/api'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { admin: supabase } = auth

  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = await parseBody(req, leadUpdateSchema)
  if (!parsed.ok) return parsed.response
  // Only fields the caller actually sent are written (the schema whitelists them).
  const updateData = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined))

  const { error } = await supabase.from('renovation_requests').update(updateData).eq('id', id)

  if (error) {
    console.error('[renovation-requests/update]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not update the request' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuthApi()
  if (!auth.ok) return auth.response
  const { userId, role, admin: supabase } = auth

  const isAdmin = role === 'admin'

  let query = supabase.from('renovation_requests').select('*').eq('id', id)

  if (!isAdmin) {
    // Scope to the authenticated user's own submissions only.
    query = query.eq('user_id', userId)
  }

  const { data, error } = await query.single()

  if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ request: data })
}
