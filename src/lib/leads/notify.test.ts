import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mail = vi.hoisted(() => ({ sendRawEmail: vi.fn() }))
vi.mock('@/lib/notifications', () => mail)

import { newLeadEmail, notifyNewLead, type NewLead } from './notify'

const lead: NewLead = {
  id: '3f1c2a9e-8b7d-4c6e-9a1f-2b3c4d5e6f70',
  request_number: 'REQ-20261119-0001',
  full_name: 'Asha <b>Verma</b>',
  mobile: '9876543210',
  email: 'asha@example.com',
  city: 'Noida',
  locality: 'Sector 62',
  property_type: '3BHK',
  scope: ['kitchen', 'false_ceiling'],
  carpet_area_sqft: 1350,
  budget_range: '10_20L',
  timeline_preference: 'within_1_month',
  preferred_contact_time: null,
  notes: 'Call after 6pm <script>',
}

const env = { ...process.env }
beforeEach(() => {
  mail.sendRawEmail.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  process.env = { ...env }
})

describe('newLeadEmail', () => {
  it('lists the lead details, escaped, with a link to the lead', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example'
    const { subject, html } = newLeadEmail(lead)
    expect(subject).toBe('New lead REQ-20261119-0001: Sector 62, Noida')
    expect(html).toContain('Asha &lt;b&gt;Verma&lt;/b&gt;')
    expect(html).toContain('Kitchen, False ceiling')
    expect(html).toContain('1,350 sq ft')
    expect(html).toContain('10 20L')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script>')
    expect(html).toContain(`https://app.example/admin/leads/${lead.id}`)
    expect(html).not.toContain('Best time to call') // empty rows are left out
  })

  it('keeps personal details out of the subject', () => {
    expect(newLeadEmail(lead).subject).not.toMatch(/Asha|9876543210|asha@/)
  })
})

describe('notifyNewLead', () => {
  it('sends to the single inbox in LEADS_NOTIFY_EMAIL', async () => {
    process.env.LEADS_NOTIFY_EMAIL = ' leads@homeserve.example '
    await notifyNewLead(lead)
    expect(mail.sendRawEmail).toHaveBeenCalledWith('leads@homeserve.example', expect.any(String), expect.any(String))
  })

  it('sends nothing and logs a warning when LEADS_NOTIFY_EMAIL is not set', async () => {
    delete process.env.LEADS_NOTIFY_EMAIL
    await notifyNewLead(lead)
    expect(mail.sendRawEmail).not.toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/LEADS_NOTIFY_EMAIL is not set/))
  })

  it('never throws, even if sending fails', async () => {
    process.env.LEADS_NOTIFY_EMAIL = 'leads@homeserve.example'
    mail.sendRawEmail.mockRejectedValue(new Error('provider down'))
    await expect(notifyNewLead(lead)).resolves.toBeUndefined()
    expect(console.error).toHaveBeenCalled()
  })
})
