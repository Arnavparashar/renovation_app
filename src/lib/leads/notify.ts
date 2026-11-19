import { sendRawEmail } from '@/lib/notifications'
import { baseEmailLayout } from '@/lib/notifications/email-layout'
import { escapeHtml } from '@/lib/notifications/escape'

/**
 * New-lead email to HomeServe (T4.1, PRD F-11 / Q10 / Q11).
 * Recipient: the single inbox in env `LEADS_NOTIFY_EMAIL`. If it is not set, nothing is sent and a
 * warning is logged. Best-effort: this never throws, so a mail problem can't fail the visitor's
 * submission.
 */

export interface NewLead {
  id: string
  request_number: string | null
  full_name: string
  mobile: string
  email: string | null
  city: string
  locality: string
  property_type: string
  scope: string[]
  carpet_area_sqft: number | null
  budget_range: string | null
  timeline_preference: string | null
  preferred_contact_time: string | null
  notes: string | null
}

const SCOPE_LABEL: Record<string, string> = {
  full_home: 'Full home',
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  living_room: 'Living room',
  bedroom: 'Bedroom',
  painting: 'Painting',
  flooring: 'Flooring',
  false_ceiling: 'False ceiling',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  carpentry: 'Carpentry',
  civil_work: 'Civil work',
  other: 'Other',
}

const humanise = (v: string | null | undefined) => (v ? v.replace(/_/g, ' ') : null)

export function newLeadEmail(lead: NewLead): { subject: string; html: string } {
  const ref = lead.request_number ?? lead.id.slice(0, 8)
  const rows: Array<[string, string | null]> = [
    ['Name', lead.full_name],
    ['Mobile', lead.mobile],
    ['Email', lead.email],
    ['Location', `${lead.locality}, ${lead.city}`],
    ['Property', lead.property_type],
    ['Scope', lead.scope.map((s) => SCOPE_LABEL[s] ?? s).join(', ')],
    ['Area', lead.carpet_area_sqft ? `${Math.round(lead.carpet_area_sqft).toLocaleString('en-IN')} sq ft` : null],
    ['Budget', humanise(lead.budget_range)],
    ['Timeline', humanise(lead.timeline_preference)],
    ['Best time to call', lead.preferred_contact_time],
  ]
  const tableRows = rows
    .filter(([, v]) => v)
    .map(
      ([k, v], i) =>
        `<tr${i % 2 === 0 ? ' style="background:#f9fafb;"' : ''}><td style="padding:10px 16px;font-weight:600;color:#374151;border-bottom:1px solid #e5e7eb;width:35%;">${k}</td><td style="padding:10px 16px;color:#111827;border-bottom:1px solid #e5e7eb;">${escapeHtml(v)}</td></tr>`,
    )
    .join('')

  const html = baseEmailLayout(
    `
    <h2 style="color:#111827;margin:0 0 16px;">New renovation lead ${escapeHtml(ref)}</h2>
    <table style="width:100%;border:1px solid #e5e7eb;border-radius:8px;border-collapse:collapse;margin:0 0 20px;">${tableRows}</table>
    ${lead.notes ? `<p style="color:#374151;white-space:pre-line;margin:0 0 20px;">${escapeHtml(lead.notes)}</p>` : ''}
    <a href="${process.env.NEXT_PUBLIC_APP_URL ?? ''}/admin/leads/${encodeURIComponent(lead.id)}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Open lead</a>
  `,
    'New renovation lead',
  )
  // Subject is plain text (no escaping); keep personal details out of it.
  return { subject: `New lead ${ref}: ${lead.locality}, ${lead.city}`, html }
}

export async function notifyNewLead(lead: NewLead): Promise<void> {
  const to = process.env.LEADS_NOTIFY_EMAIL?.trim()
  if (!to) {
    console.warn('[leads] LEADS_NOTIFY_EMAIL is not set; no new-lead email was sent')
    return
  }
  try {
    const { subject, html } = newLeadEmail(lead)
    await sendRawEmail(to, subject, html)
  } catch (err) {
    console.error('[leads] new-lead email failed', err instanceof Error ? err.name : 'unknown')
  }
}
