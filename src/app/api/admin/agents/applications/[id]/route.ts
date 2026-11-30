import { NextRequest, NextResponse } from 'next/server'

import { agentApplicationDecisionSchema } from '@/lib/agents/commission'
import { requireAdminApi } from '@/lib/api-auth'
import { logAdmin } from '@/lib/maintenance/audit'
import { isUuid } from '@/lib/validations/api'

/**
 * PATCH /api/admin/agents/applications/:id  { approve: boolean, reason?: string }
 *
 * Approve (the applicant's role becomes 'agent') or reject a referral-agent application
 * (BUILD-PLAN T8.4, migration 040). MFA admin only. The decision runs in the database function
 * review_agent_application(), called with the ADMIN'S OWN client, so the database checks admin + aal2
 * again and does the status change and the role change in one transaction. Audit-logged.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response

  if (!isUuid(params.id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = agentApplicationDecisionSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Send { "approve": true | false, "reason"?: string }' }, { status: 400 })
  }
  const { approve, reason } = parsed.data

  const { data, error } = await auth.supabase.rpc('review_agent_application', {
    p_application_id: params.id,
    p_approve: approve,
    p_rejection_reason: approve ? null : (reason ?? null),
  })
  if (error) {
    switch (error.code) {
      case 'P0002':
        return NextResponse.json({ error: 'Application not found' }, { status: 404 })
      case 'HS409':
        return NextResponse.json(
          {
            error:
              'This application can no longer be decided: it was already reviewed, or the applicant is not a customer account.',
          },
          { status: 409 },
        )
      case '42501':
        return NextResponse.json({ error: 'Admin with two-factor authentication required.' }, { status: 403 })
      default:
        console.error('[admin/agents/applications]', error.code)
        return NextResponse.json({ error: 'Could not save the decision' }, { status: 500 })
    }
  }

  await logAdmin(auth.admin, auth.userId, {
    action: approve ? 'agent_application.approve' : 'agent_application.reject',
    entity_type: 'agent_application',
    entity_id: params.id,
    summary: approve ? 'Approved an agent application' : 'Rejected an agent application',
    details: approve ? {} : { reason: reason ?? null },
  })
  return NextResponse.json({ ok: true, status: data })
}
