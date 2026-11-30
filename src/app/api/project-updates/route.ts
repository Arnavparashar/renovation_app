import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authenticateRequest, isMfaAdminRequest } from '@/lib/supabase/request-auth'
import { isUuid, parseBody, projectUpdateSchema } from '@/lib/validations/api'

// GET /api/project-updates?booking_id=xxx — admin or homeowner
export async function GET(req: NextRequest) {
  const bookingId = req.nextUrl.searchParams.get('booking_id')
  if (!isUuid(bookingId)) return NextResponse.json({ error: 'A valid booking_id is required' }, { status: 400 })

  const auth = await authenticateRequest()
  const user = auth.kind === 'user' ? auth.user : null
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()

  // Check role
  const { data: profile } = await admin.from('user_profiles').select('role').eq('user_id', user.id).single()
  const isAdmin = await isMfaAdminRequest(auth, profile?.role)

  let query = admin
    .from('project_updates')
    .select('*')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false })

  if (!isAdmin) {
    // Homeowner: verify booking ownership and only show public updates
    const { data: booking } = await admin
      .from('bookings')
      .select('id')
      .eq('id', bookingId)
      .eq('homeowner_id', user.id)
      .single()
    if (!booking) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    query = query.eq('is_public', true)
  }

  const { data, error } = await query
  if (error) {
    console.error('[project-updates/list]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not load updates' }, { status: 500 })
  }
  return NextResponse.json(data)
}

// POST /api/project-updates — admin only
export async function POST(req: NextRequest) {
  const { requireAdminApi } = await import('@/lib/api-auth')
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { userId, admin } = auth

  const parsed = await parseBody(req, projectUpdateSchema)
  if (!parsed.ok) return parsed.response
  const { booking_id, category, title, description, photo_urls, is_public } = parsed.data

  const { data, error } = await admin
    .from('project_updates')
    .insert({
      booking_id,
      category,
      title: title ?? null,
      description: description ?? null,
      photo_urls,
      is_public,
      created_by: userId,
    })
    .select()
    .single()

  if (error) {
    console.error('[project-updates/create]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not save the update' }, { status: 500 })
  }
  return NextResponse.json(data, { status: 201 })
}
