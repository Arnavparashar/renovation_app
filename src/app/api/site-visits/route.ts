import { NextRequest, NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/api-auth'
import { parseBody, siteVisitSchema } from '@/lib/validations/api'

export async function POST(req: NextRequest) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { userId: adminUserId, admin: supabase } = auth

  const parsed = await parseBody(req, siteVisitSchema)
  if (!parsed.ok) return parsed.response
  const { request_id, scheduled_date, scheduled_time, address, status, site_notes } = parsed.data

  const { data, error } = await supabase
    .from('site_visits')
    .insert({
      request_id,
      scheduled_date: scheduled_date || null,
      scheduled_time: scheduled_time || null,
      address: address || null,
      status,
      site_notes: site_notes || null,
      assigned_to: adminUserId,
    })
    .select()
    .single()

  if (error) {
    console.error('[site-visits/create]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not schedule the visit' }, { status: 500 })
  }

  // Also update the renovation_request status to site_visit_scheduled
  await supabase
    .from('renovation_requests')
    .update({ status: 'site_visit_scheduled' })
    .eq('id', request_id)
    .eq('status', 'qualified') // only if currently qualified

  return NextResponse.json({ siteVisit: data })
}
