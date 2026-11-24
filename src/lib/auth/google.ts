/**
 * Whether "Continue with Google" can work right now.
 *
 * `supabase.auth.signInWithOAuth` never reports a disabled provider: it just sends the browser to
 * Supabase's /authorize URL, which answers with a raw JSON error page ("Unsupported provider:
 * provider is not enabled"). So before redirecting, the button asks Supabase Auth's public settings
 * endpoint whether Google is switched on and shows a clear message if it isn't.
 *
 * - 'enabled'     → go ahead with the redirect
 * - 'disabled'    → Google is off in Supabase (Authentication → Sign In / Providers → Google)
 * - 'unreachable' → Supabase could not be reached at all (wrong URL, offline)
 * - 'unknown'     → reachable but the answer was unexpected; let the redirect try rather than block
 */
export type GoogleProviderStatus = 'enabled' | 'disabled' | 'unreachable' | 'unknown'

export async function googleProviderStatus(
  supabaseUrl: string,
  anonKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleProviderStatus> {
  let res: Response
  try {
    res = await fetchFn(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      cache: 'no-store',
    })
  } catch {
    return 'unreachable'
  }
  if (!res.ok) return 'unknown'
  try {
    const body = (await res.json()) as { external?: Record<string, unknown> }
    const google = body?.external?.google
    if (google === true) return 'enabled'
    if (google === false) return 'disabled'
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

export const GOOGLE_STATUS_MESSAGE: Record<Exclude<GoogleProviderStatus, 'enabled' | 'unknown'>, string> = {
  disabled: 'Google sign-in is not switched on yet. Please use your email and password for now.',
  unreachable: 'We could not reach the sign-in service. Please check your connection and try again.',
}
