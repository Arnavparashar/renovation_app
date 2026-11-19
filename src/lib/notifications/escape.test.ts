import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '@/test/fake-supabase'
import { escapeAll, escapeHtml } from './escape'

// Capture what would be sent to Resend.
const sent = vi.hoisted(() => [] as Array<{ to: unknown; subject: string; html: string }>)
vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: async (msg: { to: unknown; subject: string; html: string }) => {
        sent.push(msg)
        return { data: { id: 'email_1' }, error: null }
      },
    }
  },
}))
const state = vi.hoisted(() => ({ db: null as any }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => state.db.client }))

import { sendNotification } from './index'
import { notifyAdminsOfNewTicket } from '@/lib/support/notify'
import type { SupportTicket } from '@/lib/support/types'

const EVIL = '<a href="https://evil.example">Click to verify</a> & "quotes"'

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<b>"Tom" & 'Jerry'</b>`)).toBe('&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;')
  })

  it('turns null and undefined into an empty string and stringifies numbers', () => {
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(undefined)).toBe('')
    expect(escapeHtml(12)).toBe('12')
  })

  it('escapeAll escapes every value', () => {
    expect(escapeAll({ a: '<x>', b: 'ok' })).toEqual({ a: '&lt;x&gt;', b: 'ok' })
  })
})

describe('emails never contain raw user-entered HTML', () => {
  const env = { ...process.env }
  beforeEach(() => {
    sent.length = 0
    process.env.RESEND_API_KEY = 're_' + 'a'.repeat(20)
    state.db = fakeSupabase((c) => (c.table === 'user_profiles' ? { data: [{ email: 'admin@example.com' }] } : {}))
  })
  afterEach(() => {
    process.env = { ...env }
  })

  it('templated notifications escape data in the body and keep the subject as plain text', async () => {
    await sendNotification({
      userId: 'u1',
      event: 'booking_completed',
      data: { name: EVIL, booking_number: 'HS-1 & co' },
      channels: ['email'],
      email: "o'brien@example.com",
    })
    expect(sent).toHaveLength(1)
    const [msg] = sent
    expect(msg.html).not.toContain('<a href="https://evil.example">')
    expect(msg.html).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;')
    expect(msg.subject).toContain('HS-1 & co') // subject is plain text: not entity-encoded
    expect(msg.to).toBe("o'brien@example.com") // recipient address untouched
  })

  it('the contact-form admin email escapes the visitor’s name, subject and message', async () => {
    const ticket: SupportTicket = {
      id: 't1',
      ticket_number: 'TKT-1',
      user_id: null,
      name: EVIL,
      email: 'visitor@example.com',
      phone: null,
      subject: '<img src=x onerror=alert(1)>',
      category: 'general',
      status: 'open',
      source: 'contact_form',
      created_at: '',
      updated_at: '',
      resolved_at: null,
    }
    await notifyAdminsOfNewTicket(ticket, '<script>alert(1)</script>')
    const [msg] = sent
    expect(msg.html).not.toMatch(/<a href="https:\/\/evil|<img src=x|<script>/)
    expect(msg.html).toContain('&lt;script&gt;')
  })
})
