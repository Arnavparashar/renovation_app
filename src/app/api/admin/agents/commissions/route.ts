import { NextRequest, NextResponse } from 'next/server'

import { commissionAmountWarning, createCommissionSchema } from '@/lib/agents/commission'
import { requireAdminApi } from '@/lib/api-auth'
import { logAdmin } from '@/lib/maintenance/audit'

/**
 * POST /api/admin/agents/commissions  { renovation_request_id, amount, admin_notes? }
 *
 * Create the fixed commission for a lead an agent referred (BUILD-PLAN T8.4, migration 040).
 * MFA admin only. The agent is ALWAYS the lead's referring agent, read on the server; the client
 * cannot choose it. One commission per lead. Amounts outside ₹5,000–10,000 are saved with a warning.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { admin, userId: adminId } = auth

  const parsed = createCommissionSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 })
  }
  const { renovation_request_id, amount, admin_notes } = parsed.data

  const { data: lead } = await admin
    .from('renovation_requests')
    .select('id, request_number, referred_by_agent_id')
    .eq('id', renovation_request_id)
    .maybeSingle()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  if (!lead.referred_by_agent_id) {
    return NextResponse.json({ error: 'This lead was not referred by an agent' }, { status: 422 })
  }

  const { data: commission, error } = await admin
    .from('agent_commissions')
    .insert({
      agent_id: lead.referred_by_agent_id,
      renovation_request_id: lead.id,
      commission_type: 'fixed',
      amount,
      status: 'pending',
      admin_notes: admin_notes ?? null,
      created_by: adminId,
    })
    .select('id, agent_id, renovation_request_id, commission_type, amount, status, admin_notes')
    .single()
  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'This lead already has a commission; edit it instead' }, { status: 409 })
    }
    console.error('[admin/agents/commissions]', error.code)
    return NextResponse.json({ error: 'Could not save the commission' }, { status: 500 })
  }

  await logAdmin(admin, adminId, {
    action: 'agent_commission.create',
    entity_type: 'agent_commission',
    entity_id: commission.id,
    summary: `Set a ₹${amount} commission for lead ${lead.request_number}`,
    details: { amount, renovation_request_id: lead.id },
  })
  return NextResponse.json({ ok: true, commission, warning: commissionAmountWarning(amount) }, { status: 201 })
}
