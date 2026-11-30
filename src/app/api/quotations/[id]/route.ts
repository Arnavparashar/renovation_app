import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { authenticateRequest, isMfaAdminRequest } from '@/lib/supabase/request-auth'
import { ADMIN_QUOTATION_TRANSITIONS, CUSTOMER_QUOTATION_TRANSITIONS, allowedFrom } from '@/lib/status-transitions'

const patchSchema = z.object({
  status: z.enum(['rejected', 'revision_requested', 'sent']),
  rejection_reason: z.string().max(1000).nullish(),
})

async function getSupabase() {
  const cookieStore = cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cs: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
      },
    },
  })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await authenticateRequest(req, { cookieClient: getSupabase })
  if (auth.kind !== 'user') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // User-scoped client (cookie session or verified bearer token): RLS applies.
  const { user, supabase } = auth

  const { data, error } = await supabase.from('quotations').select('*').eq('id', id).single()

  if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Defence-in-depth alongside RLS: a non-admin may only read a quotation tied to their own
  // lead. RLS already enforces this at the DB layer, but the route shouldn't rely on that alone.
  const { data: profile } = await supabase.from('user_profiles').select('role').eq('user_id', user.id).single()
  const isAdmin = await isMfaAdminRequest(auth, profile?.role)
  if (!isAdmin) {
    const { data: lead } = await supabase
      .from('renovation_requests')
      .select('user_id')
      .eq('id', data.request_id)
      .maybeSingle()
    if (lead?.user_id !== user.id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  // Mark as viewed if customer is viewing
  if (!isAdmin && data.status === 'sent') {
    await supabase
      .from('quotations')
      .update({ status: 'viewed', viewed_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'sent')
  }

  return NextResponse.json({ quotation: data })
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await authenticateRequest(req, { cookieClient: getSupabase })
  if (auth.kind !== 'user') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // User-scoped client (cookie session or verified bearer token): RLS applies.
  const { user, supabase } = auth

  const raw = await req.json().catch(() => null)
  // Accepting creates the project and its milestones, so it has its own endpoint.
  if (raw?.status === 'accepted') {
    return NextResponse.json({ error: `Accept a quotation with POST /api/quotations/${id}/accept.` }, { status: 400 })
  }
  const parsed = patchSchema.safeParse(raw)
  if (!parsed.success)
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 })
  const body = parsed.data

  const { data: profile } = await supabase.from('user_profiles').select('role').eq('user_id', user.id).single()
  const isAdmin = await isMfaAdminRequest(auth, profile?.role)

  // Which current statuses this change is allowed from, for this caller.
  const from = allowedFrom(isAdmin ? ADMIN_QUOTATION_TRANSITIONS : CUSTOMER_QUOTATION_TRANSITIONS, body.status)
  if (!from) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // Customers may only change their own quotation.
  if (!isAdmin) {
    const { data: quote } = await supabase.from('quotations').select('request_id').eq('id', id).maybeSingle()
    const { data: lead } = quote
      ? await supabase.from('renovation_requests').select('user_id').eq('id', quote.request_id).maybeSingle()
      : { data: null }
    if (!quote || lead?.user_id !== user.id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const updateData: Record<string, unknown> = { status: body.status }
  if (body.status === 'rejected') {
    updateData.rejected_at = new Date().toISOString()
    updateData.rejection_reason = body.rejection_reason ?? null
  }
  if (body.status === 'sent') updateData.sent_at = new Date().toISOString()

  // One conditional update: it only applies while the quotation is still in an allowed status.
  const { data, error } = await supabase
    .from('quotations')
    .update(updateData)
    .eq('id', id)
    .in('status', from as string[])
    .select()
    .maybeSingle()

  if (error) {
    console.error('[quotations/update]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not update the quotation' }, { status: 500 })
  }
  if (!data) {
    return NextResponse.json(
      { error: 'This quotation can no longer be changed this way. Refresh to see its current status.' },
      { status: 409 },
    )
  }

  return NextResponse.json({ quotation: data })
}
