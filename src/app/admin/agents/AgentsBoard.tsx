'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Handshake, UserPlus, X } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/shared'
import { COMMISSION_TRANSITIONS, commissionAmountWarning, type CommissionStatus } from '@/lib/agents/commission'
import { formatDate } from '@/lib/utils'

export interface AgentApplicationRow {
  id: string
  fullName: string
  phone: string
  city: string | null
  occupation: string | null
  message: string | null
  status: 'pending' | 'approved' | 'rejected'
  rejectionReason: string | null
  createdAt: string
}

export interface ReferralRow {
  leadId: string
  requestNumber: string
  client: string
  area: string
  leadStatus: string
  createdAt: string
  agent: string
  commission: { id: string; amount: number; status: CommissionStatus; adminNotes: string | null } | null
}

const APP_BADGE = { pending: 'amber', approved: 'emerald', rejected: 'red' } as const
const COMMISSION_BADGE = { pending: 'amber', approved: 'blue', paid: 'emerald', cancelled: 'outline' } as const

async function send(url: string, method: 'POST' | 'PATCH', body: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong')
  return data
}

function ApplicationCard({ app, onChange }: { app: AgentApplicationRow; onChange: (a: AgentApplicationRow) => void }) {
  const [saving, setSaving] = useState<'approve' | 'reject' | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  async function decide(approve: boolean) {
    setSaving(approve ? 'approve' : 'reject')
    setError('')
    try {
      await send(`/api/admin/agents/applications/${app.id}`, 'PATCH', { approve, reason: approve ? null : reason })
      onChange({ ...app, status: approve ? 'approved' : 'rejected', rejectionReason: approve ? null : reason || null })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-3 border border-ink-900/15 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink-900">{app.fullName}</p>
            <Badge variant={APP_BADGE[app.status]}>{app.status}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {[app.phone, app.city, app.occupation].filter(Boolean).join(' · ')} · applied {formatDate(app.createdAt)}
          </p>
        </div>
      </div>
      {app.message && <p className="text-sm text-stone-700">{app.message}</p>}
      {app.status === 'rejected' && app.rejectionReason && (
        <p className="text-xs text-stone-500">Reason: {app.rejectionReason}</p>
      )}
      {app.status === 'pending' && (
        <div className="space-y-2">
          {rejecting && (
            <label className="block text-xs text-stone-600">
              Reason (shown to the applicant, optional)
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                rows={2}
                className="mt-1 w-full border border-ink-900/20 p-2 text-sm"
              />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="emerald"
              loading={saving === 'approve'}
              leftIcon={<Check size={14} />}
              onClick={() => decide(true)}
            >
              Approve as agent
            </Button>
            {rejecting ? (
              <Button
                size="sm"
                variant="secondary"
                loading={saving === 'reject'}
                leftIcon={<X size={14} />}
                onClick={() => decide(false)}
              >
                Confirm rejection
              </Button>
            ) : (
              <Button size="sm" variant="secondary" leftIcon={<X size={14} />} onClick={() => setRejecting(true)}>
                Reject
              </Button>
            )}
            {error && (
              <p role="alert" className="text-xs text-rose-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CommissionEditor({ row, onChange }: { row: ReferralRow; onChange: (r: ReferralRow) => void }) {
  const c = row.commission
  const [amount, setAmount] = useState(c ? String(c.amount) : '')
  const [status, setStatus] = useState<CommissionStatus>(c?.status ?? 'pending')
  const [notes, setNotes] = useState(c?.adminNotes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  const value = Number(amount)
  const validAmount = Number.isInteger(value) && value > 0
  const warning = validAmount ? commissionAmountWarning(value) : null
  const locked = c?.status === 'paid'
  const statusOptions: CommissionStatus[] = c ? [c.status, ...COMMISSION_TRANSITIONS[c.status]] : ['pending']

  async function save() {
    setSaving(true)
    setError('')
    setSaved('')
    try {
      const d = c
        ? await send(`/api/admin/agents/commissions/${c.id}`, 'PATCH', {
            amount: value,
            status,
            admin_notes: notes || null,
          })
        : await send('/api/admin/agents/commissions', 'POST', {
            renovation_request_id: row.leadId,
            amount: value,
            admin_notes: notes || null,
          })
      onChange({
        ...row,
        commission: {
          id: d.commission.id,
          amount: Number(d.commission.amount),
          status: d.commission.status,
          adminNotes: d.commission.admin_notes,
        },
      })
      setSaved('Saved')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-stone-600">
          Amount (₹)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={amount}
            disabled={locked}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 block w-28 border border-ink-900/20 px-2 py-1.5 text-sm"
            aria-label={`Commission for ${row.client}`}
          />
        </label>
        {c && (
          <label className="text-xs text-stone-600">
            Status
            <select
              value={status}
              disabled={locked}
              onChange={(e) => setStatus(e.target.value as CommissionStatus)}
              className="mt-1 block border border-ink-900/20 px-2 py-1.5 text-sm"
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-stone-600 grow">
          Notes (admin only)
          <input
            value={notes}
            maxLength={2000}
            disabled={locked}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 block w-full min-w-40 border border-ink-900/20 px-2 py-1.5 text-sm"
          />
        </label>
        {!locked && (
          <Button size="sm" loading={saving} disabled={!validAmount} onClick={save}>
            {c ? 'Save' : 'Set commission'}
          </Button>
        )}
      </div>
      {warning && !locked && (
        <p className="flex items-center gap-1 text-xs text-amber-700">
          <AlertTriangle size={13} /> {warning}
        </p>
      )}
      {locked && <p className="text-xs text-stone-500">Paid commissions are final.</p>}
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      )}
      {saved && <p className="text-xs text-emerald-700">{saved}</p>}
    </div>
  )
}

export function AgentsBoard({
  initialApplications,
  initialReferrals,
}: {
  initialApplications: AgentApplicationRow[]
  initialReferrals: ReferralRow[]
}) {
  const [applications, setApplications] = useState(initialApplications)
  const [referrals, setReferrals] = useState(initialReferrals)
  const [showAll, setShowAll] = useState(false)
  const shownApps = showAll ? applications : applications.filter((a) => a.status === 'pending')

  return (
    <div className="space-y-8">
      <section className="space-y-3" aria-labelledby="apps-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="apps-heading" className="text-base font-semibold text-ink-900">
            Applications
          </h2>
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="coarse:min-h-11 border border-ink-900/20 bg-white px-3 py-1.5 text-xs font-medium text-ink-700"
          >
            {showAll ? 'Show waiting only' : `Show all (${applications.length})`}
          </button>
        </div>
        {shownApps.length === 0 ? (
          <EmptyState
            icon={<UserPlus size={22} />}
            title="No applications waiting"
            description="Customers apply in the Renozo app to become referral agents."
          />
        ) : (
          shownApps.map((a) => (
            <ApplicationCard
              key={a.id}
              app={a}
              onChange={(u) => setApplications((all) => all.map((x) => (x.id === u.id ? u : x)))}
            />
          ))
        )}
      </section>

      <section className="space-y-3" aria-labelledby="refs-heading">
        <h2 id="refs-heading" className="text-base font-semibold text-ink-900">
          Referred clients and commissions
        </h2>
        {referrals.length === 0 ? (
          <EmptyState
            icon={<Handshake size={22} />}
            title="No referred clients yet"
            description="Clients that agents add in the app appear here (the client agreed to be contacted)."
          />
        ) : (
          referrals.map((r) => (
            <div key={r.leadId} className="space-y-3 border border-ink-900/15 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink-900">
                    {r.client} <span className="font-normal text-stone-500">· {r.area}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {r.requestNumber} · lead {r.leadStatus.replace(/_/g, ' ')} · referred by {r.agent} ·{' '}
                    {formatDate(r.createdAt)}
                  </p>
                </div>
                {r.commission && (
                  <Badge variant={COMMISSION_BADGE[r.commission.status]}>
                    ₹{r.commission.amount.toLocaleString('en-IN')} · {r.commission.status}
                  </Badge>
                )}
              </div>
              <CommissionEditor
                row={r}
                onChange={(u) => setReferrals((all) => all.map((x) => (x.leadId === u.leadId ? u : x)))}
              />
            </div>
          ))
        )}
      </section>
    </div>
  )
}
