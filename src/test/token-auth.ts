/**
 * Test helper (T8.3b): what `authenticateRequest()` returns for a mobile-app caller whose bearer
 * token Supabase Auth has verified. Route tests swap it in at the helper boundary, so they exercise
 * each route's own ownership checks for token callers. Token verification itself is covered by
 * src/lib/supabase/request-auth.test.ts and request-auth.integration.test.ts.
 *
 * Usage in a route test:
 *   const token = vi.hoisted(() => ({ auth: null as unknown }))
 *   vi.mock('@/lib/supabase/request-auth', async (importActual) => tokenAuthMock(token, await importActual()))
 *   token.auth = bearerCaller('u2', fakeSupabase(...).client)
 */
import type { RequestAuth } from '@/lib/supabase/request-auth'

/** A verified bearer-token caller. `supabase` is the user-scoped client (RLS); `aal2` = MFA done. */
export function bearerCaller(userId: string, supabase: unknown, aal2 = false): RequestAuth {
  return {
    kind: 'user',
    via: 'bearer',
    user: { id: userId } as never,
    supabase: supabase as never,
    isAal2: async () => aal2,
  }
}

/**
 * Module factory for `vi.mock('@/lib/supabase/request-auth', …)`: while `token.auth` is set,
 * `authenticateRequest` returns it; otherwise the real helper runs (the cookie path, as before).
 */
export function tokenAuthMock(token: { auth: unknown }, actual: typeof import('@/lib/supabase/request-auth')) {
  return {
    ...actual,
    authenticateRequest: async (...args: Parameters<typeof actual.authenticateRequest>) =>
      (token.auth as RequestAuth | null) ?? actual.authenticateRequest(...args),
  }
}
