/** Where a signed-in user of each role lands by default. */
export const ROLE_HOME: Record<string, string> = {
  homeowner: '/homeowner/dashboard',
  contractor: '/contractor/dashboard',
  admin: '/admin/dashboard',
  agent: '/agent', // referral agents work in the mobile app; the website shows a summary page (T8.5)
}

/** Home for a role; an unknown role goes to the public home page (never a page that redirects back). */
export function homeForRole(role: string | null | undefined): string {
  return (role && ROLE_HOME[role]) || '/'
}

const PORTAL: Record<string, string> = {
  homeowner: '/homeowner',
  contractor: '/contractor',
  admin: '/admin',
  agent: '/agent',
}

/** Where a signed-in user of each role manages their own account details. */
export const ROLE_PROFILE: Record<string, string> = {
  homeowner: '/homeowner/profile',
  contractor: '/contractor/profile',
  admin: '/admin/profile',
  agent: '/agent', // the agent page includes the account section
}

/** Roles with an in-app notification feed. Admin has none yet — they work off the list pages directly. */
export const ROLE_NOTIFICATIONS: Record<string, string> = {
  homeowner: '/homeowner/notifications',
  contractor: '/contractor/notifications',
}

/**
 * Only follow a `redirect` / `next` value that is a same-site path inside the user's own portal (or a
 * public page). Anything else — another origin, protocol-relative URLs, another role's portal — falls
 * back to the role's dashboard, so the parameter can never be used as an open redirect.
 */
export function safeNext(raw: string | null | undefined, role: string): string {
  const home = ROLE_HOME[role] ?? '/homeowner/dashboard'
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\r\n]/.test(raw)) return home
  const isPortal = Object.values(PORTAL).some((p) => raw === p || raw.startsWith(p + '/'))
  if (isPortal) return raw === PORTAL[role] || raw.startsWith((PORTAL[role] ?? '/homeowner') + '/') ? raw : home
  return raw
}
