/**
 * Static checks for migration 032 (no database needed):
 * - it only redefines private.is_admin() and re-states its grants: nothing touches tables or data
 * - is_admin() requires both the admin role and an aal2 (MFA-verified) JWT
 * - the 005 safety settings are kept
 * The behaviour itself was verified against a throwaway local Postgres container (see AGENTS.md
 * decision log, T2.8).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const sql = readFileSync(fileURLToPath(new URL('../migrations/032_admin_requires_mfa.sql', import.meta.url)), 'utf8')
const withoutComments = sql.replace(/--[^\n]*/g, '')
const body = withoutComments.match(/AS \$\$([\s\S]*?)\$\$;/)?.[1] ?? ''
const outsideBody = withoutComments.replace(/AS \$\$[\s\S]*?\$\$;/, 'AS <body>;')

describe('migration 032', () => {
  it('only redefines private.is_admin() and re-states its grants', () => {
    const statements = outsideBody
      .split(';')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    expect(statements).toEqual([
      'CREATE OR REPLACE FUNCTION private.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS <body>',
      'REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC',
      'GRANT EXECUTE ON FUNCTION private.is_admin() TO anon, authenticated, service_role',
    ])
  })

  it('contains no statement that changes tables, policies or data', () => {
    expect(withoutComments).not.toMatch(/\b(UPDATE|DELETE|INSERT|TRUNCATE|DROP|ALTER|POLICY)\b/i)
  })

  it('requires the admin role AND an aal2 session', () => {
    const b = body.replace(/\s+/g, ' ')
    expect(b).toContain("private.current_user_role() = 'admin'")
    expect(b).toContain("AND (SELECT auth.jwt() ->> 'aal') = 'aal2'")
    expect(b).toMatch(/COALESCE\(.*, false \)/)
  })
})
