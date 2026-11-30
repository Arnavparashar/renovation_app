import { NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { authenticateRequest, isMfaAdminRequest } from '@/lib/supabase/request-auth'
import { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

/** `isAdmin` = role 'admin' AND an MFA-verified (aal2) session. Use it, never `role === 'admin'`, to grant admin access. */
export type Auth =
  { ok: true; user: User; admin: Admin; role: string; isAdmin: boolean } | { ok: false; res: NextResponse }

const deny = (status: number, error: string): Auth => ({ ok: false, res: NextResponse.json({ error }, { status }) })

/**
 * Signed-in user (server-verified): website cookie session or mobile-app bearer token (verified by
 * Supabase Auth, T8.3b). `admin` is the service-role client for writes the API has authorised; it is
 * never chosen because a token is present.
 */
export async function requireUser(): Promise<Auth> {
  const auth = await authenticateRequest()
  if (auth.kind !== 'user') return deny(401, 'Unauthorized')
  const user = auth.user
  const admin = createAdminClient()
  const { data: profile } = await admin.from('user_profiles').select('role').eq('user_id', user.id).single()
  const role = profile?.role ?? 'homeowner'
  return { ok: true, user, admin, role, isAdmin: await isMfaAdminRequest(auth, role) }
}

/**
 * Server-side admin gate with MFA enforcement.
 *
 * Requires:
 *   1. User is authenticated (aal1 or aal2)
 *   2. User has role = 'admin' in user_profiles (verified server-side, not from client state)
 *   3. Session has passed TOTP challenge (aal2) — prevents admin API access if
 *      the admin is logged in but has not completed MFA this session.
 *
 * Never rely on the route being hidden in the UI.
 */
export async function requireAdmin(): Promise<Auth> {
  const a = await requireUser()
  if (!a.ok) return a
  if (a.role !== 'admin') return deny(403, 'Forbidden')
  // MFA check: the session must be at Authenticator Assurance Level 2
  if (!a.isAdmin) return deny(403, 'MFA verification required. Please complete two-factor authentication.')
  return a
}

/** Contact details used for notifications. */
export async function contactFor(admin: Admin, userId: string) {
  const [{ data: profile }, { data: authUser }] = await Promise.all([
    admin.from('user_profiles').select('full_name, phone').eq('user_id', userId).single(),
    admin.auth.admin.getUserById(userId),
  ])
  return {
    name: profile?.full_name ?? 'Customer',
    phone: profile?.phone ?? '',
    email: authUser?.user?.email ?? '',
  }
}
