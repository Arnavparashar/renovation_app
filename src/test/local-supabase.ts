/**
 * Helpers for integration tests against a LOCAL Supabase stack (never production).
 * Tests are skipped unless RENOZO_IT_API_URL points at 127.0.0.1/localhost and the keys are set:
 *
 *   eval "$(npx supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET)=' \
 *     | sed 's/^/export RENOZO_IT_/')"
 *
 * Accounts come from supabase/seed.sql (password LocalTest-2026!).
 */
import { createHmac } from 'node:crypto'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const IT = {
  url: process.env.RENOZO_IT_API_URL ?? '',
  anon: process.env.RENOZO_IT_ANON_KEY ?? '',
  service: process.env.RENOZO_IT_SERVICE_ROLE_KEY ?? '',
  jwtSecret: process.env.RENOZO_IT_JWT_SECRET ?? '',
}

/** True only for a local stack with all keys present. */
export const IT_ENABLED =
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(IT.url) && !!IT.anon && !!IT.service && !!IT.jwtSecret

/** Point the app's server code (createAdminClient, request-auth) at the local stack. */
export function useLocalStackEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = IT.url
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = IT.anon
  process.env.SUPABASE_SERVICE_ROLE_KEY = IT.service
}

export const PASSWORD = 'LocalTest-2026!'

export function anonClient(): SupabaseClient {
  return createClient(IT.url, IT.anon, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function serviceClient(): SupabaseClient {
  return createClient(IT.url, IT.service, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function signIn(email: string): Promise<{ c: SupabaseClient; token: string; userId: string }> {
  const c = anonClient()
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error || !data.session) throw new Error(`${email}: ${error?.message}`)
  return { c, token: data.session.access_token, userId: data.user.id }
}

export const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

export function signHS256(claims: object, secret: string): string {
  const head = b64url({ alg: 'HS256', typ: 'JWT' })
  const body = b64url(claims)
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${sig}`
}

export const claimsOf = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s). */
export function totp(base32: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const ch of base32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)))
  const h = createHmac('sha1', key).update(counter).digest()
  const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

/**
 * Real website session cookies (the exact format @supabase/ssr writes) for a seed account, so tests
 * can drive the middleware and server pages as a signed-in user.
 */
export async function sessionCookies(email: string): Promise<{ name: string; value: string }[]> {
  const { createServerClient } = await import('@supabase/ssr')
  const { c } = await signIn(email)
  const { data } = await c.auth.getSession()
  const jar = new Map<string, string>()
  const ssr = createServerClient(IT.url, IT.anon, {
    cookies: {
      getAll: () => Array.from(jar).map(([name, value]) => ({ name, value })),
      setAll: (list: { name: string; value: string }[]) => list.forEach(({ name, value }) => jar.set(name, value)),
    },
  })
  await ssr.auth.setSession({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token })
  return Array.from(jar).map(([name, value]) => ({ name, value }))
}

/**
 * Sign in as the local admin and complete TOTP, giving an aal2 token. Returns `cleanup` to remove
 * the temporary factor (call it in afterAll).
 */
export async function adminWithMfa(): Promise<{ token: string; aal1Token: string; cleanup: () => Promise<void> }> {
  const admin = await signIn('admin@example.test')
  const aal1Token = admin.token
  const { data: enrolled, error } = await admin.c.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: `it-${Date.now()}`,
  })
  if (error || !enrolled) throw new Error(error?.message)
  const { error: verr } = await admin.c.auth.mfa.challengeAndVerify({
    factorId: enrolled.id,
    code: totp(enrolled.totp.secret),
  })
  if (verr) throw new Error(verr.message)
  const { data: s } = await admin.c.auth.getSession()
  return {
    token: s.session!.access_token,
    aal1Token,
    cleanup: async () => {
      await admin.c.auth.mfa.unenroll({ factorId: enrolled.id })
    },
  }
}
