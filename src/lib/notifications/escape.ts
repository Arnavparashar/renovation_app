/**
 * HTML escaping for email bodies. Every value that came from a user (names, messages, subjects,
 * addresses…) must go through `escapeHtml` before it is placed in an email's HTML, so a visitor
 * can't inject markup or links into mail that HomeServe sends (including mail to admins).
 * Subjects are plain text and must NOT be escaped.
 */
const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c])
}

/** A copy of `data` with every value HTML-escaped (for template bodies). */
export function escapeAll(data: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, escapeHtml(v)]))
}
