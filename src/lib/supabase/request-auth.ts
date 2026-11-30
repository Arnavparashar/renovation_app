/**
 * Who is calling this API route: a cookie session (website) or a Supabase access token in
 * `Authorization: Bearer <token>` (mobile app). BUILD-PLAN T8.3, specs/MOBILE-PRD.md §7.
 *
 * Rules:
 *   • If an Authorization header is present, ONLY the bearer token is considered (no cookie
 *     fallback), and a bad token is a 401, never an anonymous or cookie request.
 *   • Every bearer token is verified by Supabase Auth on the server (`auth.getUser(token)`:
 *     signature, expiry, user exists). Decoding the token without verification is used only to
 *     REJECT early (malformed, not a user token such as the anon or service-role key, expired,
 *     issued by another project), never to accept.
 *   • A bearer caller gets a user-scoped client (anon key + their token): RLS applies. Nothing
 *     here ever switches to the service-role client because a token is present.
 *   • Without an Authorization header the cookie path is exactly the previous behaviour
 *     (`createClient()` + `getUser()`); its MFA level is still read from the session.
 */
import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js'

import { sessionIsAal2 } from '@/lib/auth/mfa'
import { createClient as createCookieClient } from '@/lib/supabase/server'

export type BearerRejection =
  | 'not_bearer' // Authorization header is not "Bearer <token>"
  | 'malformed' // not a JWT we can read
  | 'not_user_token' // role is not 'authenticated' (anon key, service-role key, …) or anonymous user
  | 'expired'
  | 'wrong_issuer' // issued by another Supabase project
  | 'rejected' // Supabase Auth did not accept it (forged signature, revoked user, …)

export type RequestAuth =
  | { kind: 'none' } // no credentials at all
  | { kind: 'invalid'; reason: BearerRejection } // bearer header present but not accepted
  | {
      kind: 'user'
      via: 'cookie' | 'bearer'
      user: User
      /** User-scoped client: RLS applies. */
      supabase: SupabaseClient
      /** MFA level of THIS request: from the session (cookie) or the verified token (bearer). */
      isAal2: () => Promise<boolean>
    }

interface TokenClaims {
  sub?: unknown
  role?: unknown
  exp?: unknown
  iss?: unknown
  aal?: unknown
  is_anonymous?: unknown
}

function decodeClaims(token: string): TokenClaims | null {
  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as unknown
    return claims && typeof claims === 'object' ? (claims as TokenClaims) : null
  } catch {
    return null
  }
}

/** "Bearer abc" → "abc"; anything else → null. */
export function parseBearer(header: string | null | undefined): string | null {
  const m = /^Bearer[ ]+([^\s]+)\s*$/i.exec(header ?? '')
  return m ? m[1] : null
}

/** Cheap checks on the UNVERIFIED claims. Only ever used to reject. */
export function precheckClaims(
  claims: TokenClaims | null,
  supabaseUrl: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): BearerRejection | null {
  if (!claims || typeof claims.sub !== 'string' || typeof claims.exp !== 'number') return 'malformed'
  if (claims.role !== 'authenticated' || claims.is_anonymous === true) return 'not_user_token'
  if (claims.exp <= nowSeconds) return 'expired'
  if (claims.iss !== `${supabaseUrl.replace(/\/+$/, '')}/auth/v1`) return 'wrong_issuer'
  return null
}

export interface BearerConfig {
  supabaseUrl: string
  anonKey: string
  /** For tests: build the user-scoped client. */
  makeClient?: (url: string, key: string, token: string) => SupabaseClient
}

function defaultMakeClient(url: string, key: string, token: string): SupabaseClient {
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

/** Verify a bearer Authorization header with Supabase Auth. */
export async function verifyBearer(authorization: string, config: BearerConfig): Promise<RequestAuth> {
  const token = parseBearer(authorization)
  if (!token) return { kind: 'invalid', reason: 'not_bearer' }

  const claims = decodeClaims(token)
  const early = precheckClaims(claims, config.supabaseUrl)
  if (early) return { kind: 'invalid', reason: early }

  const supabase = (config.makeClient ?? defaultMakeClient)(config.supabaseUrl, config.anonKey, token)
  let user: User | null = null
  try {
    // Server-side verification by Supabase Auth (signature, expiry, user still exists).
    const { data, error } = await supabase.auth.getUser(token)
    if (!error) user = data.user
  } catch {
    user = null
  }
  if (!user || user.id !== claims!.sub) return { kind: 'invalid', reason: 'rejected' }

  // The token is now verified, so its aal claim can be trusted.
  const aal2 = claims!.aal === 'aal2'
  return { kind: 'user', via: 'bearer', user, supabase, isAal2: async () => aal2 }
}

/** A route's own cookie-session client factory (some routes build theirs with `cookies()` directly). */
export type CookieClientFactory = () => Promise<SupabaseClient> | SupabaseClient

/** Cookie session, exactly as the routes did it before T8.3. */
async function cookieAuth(
  factory: CookieClientFactory = createCookieClient as CookieClientFactory,
): Promise<RequestAuth> {
  const supabase = await factory()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { kind: 'none' }
  return {
    kind: 'user',
    via: 'cookie',
    user,
    supabase: supabase as unknown as SupabaseClient,
    isAal2: () => sessionIsAal2(supabase),
  }
}

async function authorizationFromContext(): Promise<string | null> {
  try {
    const { headers } = await import('next/headers')
    return (await headers()).get('authorization')
  } catch {
    // Not in a request context (or headers() unavailable): no bearer token. Never widens access:
    // the cookie path still has to find a valid session.
    return null
  }
}

/**
 * Authenticate the current request. Pass `req` when you have it; otherwise the header is read
 * from the Next.js request context. `cookieClient` lets a route keep its own cookie-session client
 * for the cookie path (unchanged behaviour); it is never used when a bearer header is present.
 */
export async function authenticateRequest(
  req?: { headers: Headers } | null,
  opts: { cookieClient?: CookieClientFactory } = {},
): Promise<RequestAuth> {
  const authorization = req ? req.headers.get('authorization') : await authorizationFromContext()
  if (authorization !== null && authorization !== undefined) {
    return verifyBearer(authorization, {
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
      anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    })
  }
  return cookieAuth(opts.cookieClient)
}

/**
 * Admin access for this request: role 'admin' AND MFA (aal2), for cookie and bearer callers alike.
 * Cookie: the same session check as `isMfaAdmin(supabase, role)`. Bearer: the verified token's aal.
 */
export async function isMfaAdminRequest(auth: RequestAuth, role: string | null | undefined): Promise<boolean> {
  return role === 'admin' && auth.kind === 'user' && (await auth.isAal2())
}
