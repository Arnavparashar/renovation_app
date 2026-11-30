import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Handshake, IndianRupee, Smartphone } from 'lucide-react'

import { StatCard } from '@/components/ui/shared'
import { homeForRole } from '@/lib/auth/redirect'
import { noIndex } from '@/lib/seo'
import { createClient } from '@/lib/supabase/server'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Agent — Renozo', ...noIndex }

const LEAD_STATUS: Record<string, string> = {
  new: 'Received',
  contacted: 'Contacted',
  qualified: 'In discussion',
  site_visit_scheduled: 'Site visit scheduled',
  site_visit_completed: 'Site visit done',
  quote_preparation: 'Preparing quote',
  quote_sent: 'Quote sent',
  negotiation: 'In discussion',
  won: 'Project confirmed',
  lost: 'Closed',
}

interface Referral {
  id: string
  client_name: string
  locality: string
  city: string
  lead_status: string
  submitted_at: string
  commission_amount: number | null
  commission_status: string | null
}

/**
 * Website page for referral agents (BUILD-PLAN T8.5). Agents work in the Renozo mobile app; on the
 * website they get this summary instead of being refused or bounced between portals. Everything is
 * read with the agent's own session: get_agent_referrals() returns only their referrals (migration 040).
 */
export default async function AgentPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login?redirect=/agent')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, full_name')
    .eq('user_id', user.id)
    .single()
  if (profile?.role !== 'agent') redirect(homeForRole(profile?.role))

  const { data } = await supabase.rpc('get_agent_referrals')
  const referrals = (data ?? []) as Referral[]
  const sum = (statuses: string[]) =>
    referrals
      .filter((r) => r.commission_status && statuses.includes(r.commission_status))
      .reduce((total, r) => total + Number(r.commission_amount ?? 0), 0)
  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="page-title">Hello{firstName ? `, ${firstName}` : ''}</h1>
        <p className="mt-1 text-sm text-stone-600">
          You are a Renozo referral agent. Add clients, follow their progress and see your earnings in the Renozo app.
          This page is a read-only summary.
        </p>
      </div>

      <div className="flex items-start gap-3 border border-cobalt-200 bg-cobalt-50/50 p-4 text-sm text-ink-900">
        <Smartphone size={18} className="mt-0.5 shrink-0 text-cobalt-600" />
        <p>
          Open the <strong>Renozo app</strong> on your phone and sign in with this account to add a client. Your client
          must agree to be contacted by Renozo before you add them.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Clients referred" value={referrals.length} icon={<Handshake size={18} />} />
        <StatCard
          label="Paid to you"
          value={`₹${sum(['paid']).toLocaleString('en-IN')}`}
          icon={<IndianRupee size={18} />}
        />
        <StatCard
          label="Approved or pending"
          value={`₹${sum(['approved', 'pending']).toLocaleString('en-IN')}`}
          icon={<IndianRupee size={18} />}
        />
      </div>

      <section aria-labelledby="clients-heading" className="space-y-3">
        <h2 id="clients-heading" className="text-base font-semibold text-ink-900">
          Your clients
        </h2>
        {referrals.length === 0 ? (
          <p className="text-sm text-stone-500">You have not added a client yet.</p>
        ) : (
          <ul className="divide-y divide-ink-900/10 border border-ink-900/15 bg-white">
            {referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium text-ink-900">{r.client_name}</span>{' '}
                  <span className="text-stone-500">
                    · {r.locality}, {r.city} · {formatDate(r.submitted_at)}
                  </span>
                </span>
                <span className="text-stone-700">
                  {LEAD_STATUS[r.lead_status] ?? r.lead_status}
                  {r.commission_amount !== null
                    ? ` · ₹${Number(r.commission_amount).toLocaleString('en-IN')} (${r.commission_status})`
                    : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-heading" className="space-y-2 border-t border-ink-900/10 pt-6">
        <h2 id="account-heading" className="text-base font-semibold text-ink-900">
          Your account
        </h2>
        <p className="text-sm text-stone-600">
          <Link href="/privacy" className="text-cobalt-600 hover:underline">
            Privacy policy
          </Link>{' '}
          ·{' '}
          <Link href="/privacy/rights" className="text-cobalt-600 hover:underline">
            Your data and account deletion
          </Link>
        </p>
        <form action="/api/auth/signout" method="post">
          <button
            type="submit"
            className="coarse:min-h-11 border border-ink-900/20 bg-white px-4 py-2 text-sm font-medium"
          >
            Sign out
          </button>
        </form>
      </section>
    </main>
  )
}
