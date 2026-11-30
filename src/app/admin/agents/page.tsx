import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Handshake, IndianRupee, UserPlus } from 'lucide-react'

import { StatCard } from '@/components/ui/shared'
import type { CommissionStatus } from '@/lib/agents/commission'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

import { AgentsBoard, type AgentApplicationRow, type ReferralRow } from './AgentsBoard'

export const metadata: Metadata = { title: 'Agents — Admin' }

/**
 * Referral agents (BUILD-PLAN T8.4, migration 040): review applications and set the fixed commission
 * per referred lead. The admin layout and middleware already require an MFA-verified admin; every
 * action re-checks that in its API route (and the approval again in the database).
 */
export default async function AdminAgentsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin.from('user_profiles').select('role').eq('user_id', user.id).single()
  if (profile?.role !== 'admin') redirect('/homeowner/dashboard')

  const [{ data: apps }, { data: leads }] = await Promise.all([
    admin
      .from('agent_applications')
      .select('id, user_id, full_name, phone, city, occupation, message, status, rejection_reason, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
    admin
      .from('renovation_requests')
      .select('id, request_number, full_name, city, locality, status, created_at, referred_by_agent_id')
      .not('referred_by_agent_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(300),
  ])
  const leadList = leads ?? []
  const leadIds = leadList.map((l) => l.id)
  const agentIds = Array.from(new Set(leadList.map((l) => l.referred_by_agent_id).filter(Boolean))) as string[]

  const [{ data: commissions }, { data: agents }] = await Promise.all([
    leadIds.length
      ? admin
          .from('agent_commissions')
          .select('id, renovation_request_id, amount, status, admin_notes')
          .in('renovation_request_id', leadIds)
      : Promise.resolve({
          data: [] as {
            id: string
            renovation_request_id: string
            amount: number
            status: string
            admin_notes: string | null
          }[],
        }),
    agentIds.length
      ? admin.from('user_profiles').select('user_id, full_name').in('user_id', agentIds)
      : Promise.resolve({ data: [] as { user_id: string; full_name: string | null }[] }),
  ])
  const commissionByLead = new Map((commissions ?? []).map((c) => [c.renovation_request_id, c]))
  const agentName = new Map((agents ?? []).map((a) => [a.user_id, a.full_name]))

  const applications: AgentApplicationRow[] = (apps ?? []).map((a) => ({
    id: a.id,
    fullName: a.full_name,
    phone: a.phone,
    city: a.city,
    occupation: a.occupation,
    message: a.message,
    status: a.status,
    rejectionReason: a.rejection_reason,
    createdAt: a.created_at,
  }))
  const referrals: ReferralRow[] = leadList.map((l) => {
    const c = commissionByLead.get(l.id)
    return {
      leadId: l.id,
      requestNumber: l.request_number,
      client: l.full_name,
      area: [l.locality, l.city].filter(Boolean).join(', '),
      leadStatus: l.status,
      createdAt: l.created_at,
      agent: agentName.get(l.referred_by_agent_id as string) || 'Agent',
      commission: c
        ? { id: c.id, amount: Number(c.amount), status: c.status as CommissionStatus, adminNotes: c.admin_notes }
        : null,
    }
  })

  const pending = applications.filter((a) => a.status === 'pending').length
  const owed = referrals
    .filter((r) => r.commission && (r.commission.status === 'pending' || r.commission.status === 'approved'))
    .reduce((sum, r) => sum + (r.commission?.amount ?? 0), 0)

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-6">
      <div>
        <h1 className="page-title">Agents</h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Referral agents bring in flat-owner clients through the mobile app. Approve applications here and set the
          fixed commission for each referred client (usually ₹5,000–10,000).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Applications waiting" value={pending} icon={<UserPlus size={18} />} />
        <StatCard label="Referred clients" value={referrals.length} icon={<Handshake size={18} />} />
        <StatCard
          label="Commission not yet paid"
          value={`₹${owed.toLocaleString('en-IN')}`}
          icon={<IndianRupee size={18} />}
        />
      </div>

      <AgentsBoard initialApplications={applications} initialReferrals={referrals} />
    </div>
  )
}
