/**
 * Shared authentication helpers for API routes.
 *
 * All helpers verify the user server-side via supabase.auth.getUser() — never
 * trust client-supplied user info. Callers may use the website's cookie session or, from the
 * mobile app, `Authorization: Bearer <Supabase access token>` (BUILD-PLAN T8.3). The service-role client is used only for
 * writes that the API has already authorized.
 *
 * MFA enforcement:
 *   requireAdminApi() checks that the session is at aal2 (TOTP verified) in
 *   addition to the role check. This is the same check that requireAdmin() in
 *   lib/maintenance/auth.ts performs. It is duplicated here so that API routes
 *   that import from this file rather than from lib/maintenance/auth.ts also
 *   get MFA enforcement without code changes to every individual route.
 */

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { authenticateRequest } from '@/lib/supabase/request-auth'

export type ApiAuthResult =
  | {
      ok: true
      userId: string
      role: string
      /** role = 'admin' AND the session passed MFA (aal2). Use this, never `role === 'admin'`, to grant admin access. */
      isAdmin: boolean
      admin: ReturnType<typeof createAdminClient>
      /** The caller's own client (cookie session or verified token): RLS and DB-side checks apply. */
      supabase: SupabaseClient
    }
  | { ok: false; response: NextResponse }

const fail = (status: number, error: string): ApiAuthResult => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
})

/**
 * Authenticated user (any role), from the website's cookie session or a mobile-app bearer token
 * (verified by Supabase Auth; see lib/supabase/request-auth.ts). A bad bearer token is a 401.
 */
export async function requireAuthApi(): Promise<ApiAuthResult> {
  const auth = await authenticateRequest()
  if (auth.kind !== 'user') return fail(401, 'Unauthorized')
  // Service-role client only AFTER the caller is authenticated; it is never chosen because a
  // token is present, and route code still checks ownership before using it.
  const admin = createAdminClient()
  const { data: profile } = await admin.from('user_profiles').select('role').eq('user_id', auth.user.id).single()
  const role = profile?.role ?? 'homeowner'
  // Admin = role admin AND MFA (aal2) for this request, whether it came with a cookie or a token.
  const isAdmin = role === 'admin' && (await auth.isAal2())
  return { ok: true, userId: auth.user.id, role, isAdmin, admin, supabase: auth.supabase }
}

/**
 * Admin-only API gate with MFA enforcement.
 *
 * Requires:
 *   1. Authenticated session (verified server-side)
 *   2. role = 'admin' (verified against DB, not client state)
 *   3. Session at aal2 (TOTP verified this session)
 */
export async function requireAdminApi(): Promise<ApiAuthResult> {
  const auth = await requireAuthApi()
  if (!auth.ok) return auth
  if (auth.role !== 'admin') return fail(403, 'Forbidden')
  if (!auth.isAdmin) return fail(403, 'MFA verification required. Please complete two-factor authentication.')
  return auth
}
