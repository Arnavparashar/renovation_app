import { describe, expect, it } from 'vitest'
import { ROLE_HOME, safeNext } from './redirect'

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
