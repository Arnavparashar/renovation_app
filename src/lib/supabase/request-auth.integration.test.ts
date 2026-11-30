/**
 * T8.3 integration tests: REAL tokens verified by a REAL local Supabase Auth.
 * Skipped unless pointed at a LOCAL stack (never production):
 *
 *   eval "$(npx supabase status -o env | sed 's/^/RENOZO_IT_/')"   # bash, in this repo
 *   RENOZO_IT_API_URL=… RENOZO_IT_ANON_KEY=… RENOZO_IT_SERVICE_ROLE_KEY=… RENOZO_IT_JWT_SECRET=… \
 *     npx vitest run src/lib/supabase/request-auth.integration.test.ts
 *
 * Uses the local seed accounts (supabase/seed.sql). The admin test enrols a TOTP factor for the
 * local admin and removes it again afterwards.
 */
import { createHmac, randomBytes } from 'node:crypto'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { requireAdminApi, requireAuthApi } from '@/lib/api-auth'

import { verifyBearer } from './request-auth'

const IT = {
  url: process.env.RENOZO_IT_API_URL ?? '',
  anon: process.env.RENOZO_IT_ANON_KEY ?? '',
  service: process.env.RENOZO_IT_SERVICE_ROLE_KEY ?? '',
  jwtSecret: process.env.RENOZO_IT_JWT_SECRET ?? '',
}
const enabled = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(IT.url) && !!IT.anon && !!IT.service && !!IT.jwtSecret

const headerState = vi.hoisted(() => ({ authorization: null as string | null }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(headerState.authorization ? { authorization: headerState.authorization } : {}),
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}))

const PW = 'LocalTest-2026!'
const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
function signHS256(claims: object, secret: string): string {
  const head = b64url({ alg: 'HS256', typ: 'JWT' })
  const body = b64url(claims)
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${sig}`
}
const claimsOf = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) for the admin MFA test.
function totp(base32: string, at = Date.now()): string {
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

function client(): SupabaseClient {
  return createClient(IT.url, IT.anon, { auth: { persistSession: false, autoRefreshToken: false } })
}
async function signIn(email: string): Promise<{ c: SupabaseClient; token: string }> {
  const c = client()
  const { data, error } = await c.auth.signInWithPassword({ email, password: PW })
  if (error || !data.session) throw new Error(`${email}: ${error?.message}`)
  return { c, token: data.session.access_token }
}
const cfg = () => ({ supabaseUrl: IT.url, anonKey: IT.anon })

describe.skipIf(!enabled)('bearer tokens against the local Supabase (T8.3)', () => {
  let homeowner: { c: SupabaseClient; token: string }

  beforeAll(async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = IT.url
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = IT.anon
    process.env.SUPABASE_SERVICE_ROLE_KEY = IT.service
    homeowner = await signIn('homeowner@example.test')
  })

  it('valid token: accepted, user-scoped client sees only own rows (RLS)', async () => {
    const res = await verifyBearer(`Bearer ${homeowner.token}`, cfg())
    expect(res.kind).toBe('user')
    if (res.kind !== 'user') return
    expect(res.user.email).toBe('homeowner@example.test')
    expect(await res.isAal2()).toBe(false)
    const { data } = await res.supabase.from('renovation_requests').select('user_id')
    expect(data?.length).toBeGreaterThan(0)
    expect(data!.every((r) => r.user_id === res.user.id)).toBe(true)
  })

  it('expired token: rejected (by our pre-check, and Supabase Auth rejects it too)', async () => {
    const expired = signHS256({ ...claimsOf(homeowner.token), exp: Math.floor(Date.now() / 1000) - 60 }, IT.jwtSecret)
    expect(await verifyBearer(`Bearer ${expired}`, cfg())).toEqual({ kind: 'invalid', reason: 'expired' })
    const { error } = await client().auth.getUser(expired)
    expect(error).not.toBeNull()
  })

  it('forged signature: passes the pre-checks, rejected by Supabase Auth', async () => {
    const [h, p, sig] = homeowner.token.split('.')
    const forgedSig = Buffer.from(sig, 'base64url')
    forgedSig[0] ^= 0xff
    const forged = `${h}.${p}.${forgedSig.toString('base64url')}`
    expect(await verifyBearer(`Bearer ${forged}`, cfg())).toEqual({ kind: 'invalid', reason: 'rejected' })
    // Same claims, signed with a key that is not this project's:
    const otherKey = signHS256(claimsOf(homeowner.token), randomBytes(32).toString('hex'))
    expect(await verifyBearer(`Bearer ${otherKey}`, cfg())).toEqual({ kind: 'invalid', reason: 'rejected' })
  })

  it('wrong project: a token issued by another project is rejected', async () => {
    const other = signHS256(
      { ...claimsOf(homeowner.token), iss: 'https://otherproject.supabase.co/auth/v1' },
      randomBytes(32).toString('hex'),
    )
    expect(await verifyBearer(`Bearer ${other}`, cfg())).toEqual({ kind: 'invalid', reason: 'wrong_issuer' })
  })

  it('service-role key (and anon key) used as a token: rejected', async () => {
    expect(await verifyBearer(`Bearer ${IT.service}`, cfg())).toMatchObject({ kind: 'invalid' })
    expect(await verifyBearer(`Bearer ${IT.anon}`, cfg())).toMatchObject({ kind: 'invalid' })
    headerState.authorization = `Bearer ${IT.service}`
    const res = await requireAuthApi()
    expect(!res.ok && res.response.status).toBe(401)
  })

  it('homeowner token on an admin route: 403', async () => {
    headerState.authorization = `Bearer ${homeowner.token}`
    const res = await requireAdminApi()
    expect(!res.ok && res.response.status).toBe(403)
  })

  it('no token at all (and no cookie): 401', async () => {
    headerState.authorization = null
    expect(await requireAuthApi()).toMatchObject({ ok: false })
    const res = await requireAdminApi()
    expect(!res.ok && res.response.status).toBe(401)
  })

  describe('admin tokens: MFA (aal2) still required', () => {
    let admin: { c: SupabaseClient; token: string }
    let factorId: string | undefined

    beforeAll(async () => {
      admin = await signIn('admin@example.test')
    })
    afterAll(async () => {
      if (factorId) await admin.c.auth.mfa.unenroll({ factorId })
    })

    it('admin token without MFA (aal1): 403', async () => {
      headerState.authorization = `Bearer ${admin.token}`
      const res = await requireAdminApi()
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.response.status).toBe(403)
    })

    it('admin token after TOTP (aal2): allowed', async () => {
      const { data: enrolled, error } = await admin.c.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'it-' + Date.now(),
      })
      if (error || !enrolled) throw new Error(error?.message)
      factorId = enrolled.id
      const { error: verr } = await admin.c.auth.mfa.challengeAndVerify({ factorId, code: totp(enrolled.totp.secret) })
      if (verr) throw new Error(verr.message)
      const { data: s } = await admin.c.auth.getSession()
      admin.token = s.session!.access_token
      expect(claimsOf(admin.token).aal).toBe('aal2')
      headerState.authorization = `Bearer ${admin.token}`
      expect(await requireAdminApi()).toMatchObject({ ok: true, role: 'admin', isAdmin: true })
    })
  })
})

describe.runIf(!enabled)('bearer integration tests', () => {
  it.skip('skipped: set RENOZO_IT_* to a LOCAL Supabase stack to run them', () => {})
})
