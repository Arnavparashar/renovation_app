import { NextRequest, NextResponse } from 'next/server'

import {
  canMoveCommission,
  commissionAmountWarning,
  statusTimestamps,
  updateCommissionSchema,
  type CommissionStatus,
} from '@/lib/agents/commission'
import { requireAdminApi } from '@/lib/api-auth'
import { logAdmin } from '@/lib/maintenance/audit'
import { isUuid } from '@/lib/validations/api'

/**
 * PATCH /api/admin/agents/commissions/:id  { amount?, status?, admin_notes? }
 *
 * Edit a commission (BUILD-PLAN T8.4). MFA admin only. Status moves follow COMMISSION_TRANSITIONS
 * (paid is final and its amount is locked). The update is conditional on the status read, so two
 * admins cannot overwrite each other (409). Audit-logged with before/after values.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { admin, userId: adminId } = auth

  if (!isUuid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = updateCommissionSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 })
  }
  const change = parsed.data

  const { data: current } = await admin
    .from('agent_commissions')
    .select('id, amount, status, admin_notes')
    .eq('id', params.id)
    .maybeSingle()
  if (!current) return NextResponse.json({ error: 'Commission not found' }, { status: 404 })

  const from = current.status as CommissionStatus
  const to = change.status ?? from
  if (!canMoveCommission(from, to)) {
    return NextResponse.json({ error: `A ${from} commission cannot be moved to ${to}` }, { status: 409 })
  }
  if (from === 'paid' && change.amount !== undefined && Number(change.amount) !== Number(current.amount)) {
    return NextResponse.json({ error: 'A paid commission cannot change its amount' }, { status: 409 })
  }

  const update: Record<string, unknown> = { ...statusTimestamps(from, to, new Date().toISOString()) }
  if (change.status !== undefined) update.status = to
  if (change.amount !== undefined) update.amount = change.amount
  if (change.admin_notes !== undefined) update.admin_notes = change.admin_notes ?? null

  const { data: saved, error } = await admin
    .from('agent_commissions')
    .update(update)
    .eq('id', current.id)
    .eq('status', from) // nobody changed it since we read it
    .select('id, amount, status, admin_notes, approved_at, paid_at, cancelled_at')
    .maybeSingle()
  if (error) {
    console.error('[admin/agents/commissions/:id]', error.code)
    return NextResponse.json({ error: 'Could not save the commission' }, { status: 500 })
  }
  if (!saved) return NextResponse.json({ error: 'The commission changed meanwhile; reload and retry' }, { status: 409 })

  await logAdmin(admin, adminId, {
    action: 'agent_commission.update',
    entity_type: 'agent_commission',
    entity_id: current.id,
    summary: `Commission ${from}${to !== from ? ` → ${to}` : ''}, ₹${current.amount}${
      change.amount !== undefined && Number(change.amount) !== Number(current.amount) ? ` → ₹${change.amount}` : ''
    }`,
    details: {
      before: { amount: current.amount, status: from },
      after: { amount: saved.amount, status: saved.status },
    },
  })
  return NextResponse.json({
    ok: true,
    commission: saved,
    warning: change.amount !== undefined ? commissionAmountWarning(change.amount) : null,
  })
}
