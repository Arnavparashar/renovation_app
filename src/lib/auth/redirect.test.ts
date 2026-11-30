import { describe, expect, it } from 'vitest'
import { ROLE_HOME, safeNext, homeForRole, ROLE_PROFILE } from './redirect'

describe('safeNext (open-redirect guard)', () => {
  it('falls back to the role dashboard when there is no target', () => {
    expect(safeNext(null, 'homeowner')).toBe(ROLE_HOME.homeowner)
    expect(safeNext(undefined, 'admin')).toBe(ROLE_HOME.admin)
    expect(safeNext('', 'contractor')).toBe(ROLE_HOME.contractor)
  })

  it('rejects anything that is not a same-site path', () => {
    for (const raw of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      '/ok\nSet-Cookie:x',
    ]) {
      expect(safeNext(raw, 'homeowner')).toBe(ROLE_HOME.homeowner)
    }
  })

  it("keeps paths inside the user's own portal", () => {
    expect(safeNext('/homeowner/projects', 'homeowner')).toBe('/homeowner/projects')
    expect(safeNext('/admin/leads', 'admin')).toBe('/admin/leads')
  })

  it("blocks another role's portal", () => {
    expect(safeNext('/admin/leads', 'homeowner')).toBe(ROLE_HOME.homeowner)
    expect(safeNext('/contractor/jobs', 'homeowner')).toBe(ROLE_HOME.homeowner)
  })

  it('allows public pages', () => {
    expect(safeNext('/services/kitchen', 'homeowner')).toBe('/services/kitchen')
  })

  it('falls back to the homeowner dashboard for an unknown role', () => {
    expect(safeNext(null, 'unknown')).toBe('/homeowner/dashboard')
  })
})

describe('agent role on the website (T8.5)', () => {
  it('an agent lands on /agent and has a profile link there', () => {
    expect(ROLE_HOME.agent).toBe('/agent')
    expect(ROLE_PROFILE.agent).toBe('/agent')
    expect(homeForRole('agent')).toBe('/agent')
  })
  it('an unknown or missing role goes to the public home page, never /login (no redirect loop)', () => {
    expect(homeForRole('superuser')).toBe('/')
    expect(homeForRole(null)).toBe('/')
    expect(homeForRole(undefined)).toBe('/')
  })
  it('keeps agents inside their own portal and other roles out of it', () => {
    expect(safeNext('/agent', 'agent')).toBe('/agent')
    expect(safeNext('/homeowner/requests', 'agent')).toBe('/agent')
    expect(safeNext('/admin/agents', 'agent')).toBe('/agent')
    expect(safeNext('/agent', 'homeowner')).toBe(ROLE_HOME.homeowner)
  })
})
