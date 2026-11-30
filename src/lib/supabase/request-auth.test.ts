import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const state = vi.hoisted(() => ({
  cookieUser: null as { id: string } | null,
  cookieAal: 'aal1' as string,
  authHeader: null as string | null,
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(state.authHeader ? { authorization: state.authHeader } : {}),
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.cookieUser } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: state.cookieAal } }) },
    },
  }),
}))

import { authenticateRequest, parseBearer, precheckClaims, verifyBearer } from './request-auth'

const URL_ = 'http://127.0.0.1:55421'
const now = () => Math.floor(Date.now() / 1000)
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (claims: object) => `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64(claims)}.c2ln`
const userClaims = (over: object = {}) => ({
  sub: 'user-1',
  role: 'authenticated',
  aud: 'authenticated',
  exp: now() + 3600,
  iss: `${URL_}/auth/v1`,
  aal: 'aal1',
  ...over,
})

/** Fake Supabase client: getUser(token) answers like Supabase Auth would. */
function fakeClient(result: { id: string } | 'error' | 'throw') {
  const getUser = vi.fn(async () => {
    if (result === 'throw') throw new Error('network')
    return result === 'error'
      ? { data: { user: null }, error: { message: 'invalid JWT' } }
      : { data: { user: result }, error: null }
  })
  return { client: { auth: { getUser } } as unknown as SupabaseClient, getUser }
}

const config = (client: SupabaseClient) => ({ supabaseUrl: URL_, anonKey: 'anon', makeClient: () => client })

describe('parseBearer', () => {
  it('reads "Bearer <token>" only', () => {
    expect(parseBearer('Bearer abc.def.ghi')).toBe('abc.def.ghi')
    expect(parseBearer('bearer abc')).toBe('abc')
    expect(parseBearer('Basic abc')).toBeNull()
    expect(parseBearer('Bearer')).toBeNull()
    expect(parseBearer('Bearer a b')).toBeNull()
    expect(parseBearer(null)).toBeNull()
  })
})

describe('precheckClaims (unverified claims, only ever used to reject)', () => {
  it('passes a well-formed user token', () => expect(precheckClaims(userClaims(), URL_)).toBeNull())
  it('rejects missing claims', () => expect(precheckClaims(null, URL_)).toBe('malformed'))
  it('rejects the service-role and anon keys', () => {
    expect(precheckClaims(userClaims({ role: 'service_role' }), URL_)).toBe('not_user_token')
    expect(precheckClaims(userClaims({ role: 'anon' }), URL_)).toBe('not_user_token')
  })
  it('rejects anonymous-user tokens', () =>
    expect(precheckClaims(userClaims({ is_anonymous: true }), URL_)).toBe('not_user_token'))
  it('rejects an expired token', () => expect(precheckClaims(userClaims({ exp: now() - 1 }), URL_)).toBe('expired'))
  it('rejects a token from another project', () =>
    expect(precheckClaims(userClaims({ iss: 'https://other.supabase.co/auth/v1' }), URL_)).toBe('wrong_issuer'))
})

describe('verifyBearer', () => {
  it('accepts a token Supabase Auth verifies, with aal from the verified token', async () => {
    const { client, getUser } = fakeClient({ id: 'user-1' })
    const t = token(userClaims({ aal: 'aal2' }))
    const res = await verifyBearer(`Bearer ${t}`, config(client))
    expect(getUser).toHaveBeenCalledWith(t) // verified by Supabase, not just decoded
    expect(res.kind).toBe('user')
    if (res.kind === 'user') {
      expect(res.via).toBe('bearer')
      expect(res.supabase).toBe(client) // user-scoped client, not the service role
      expect(await res.isAal2()).toBe(true)
    }
  })
  it('rejects a well-formed token that Supabase Auth refuses (forged signature)', async () => {
    const { client } = fakeClient('error')
    expect(await verifyBearer(`Bearer ${token(userClaims())}`, config(client))).toEqual({
      kind: 'invalid',
      reason: 'rejected',
    })
  })
  it('rejects when Supabase is unreachable', async () => {
    const { client } = fakeClient('throw')
    expect((await verifyBearer(`Bearer ${token(userClaims())}`, config(client))).kind).toBe('invalid')
  })
  it('rejects when the verified user is not the token subject', async () => {
    const { client } = fakeClient({ id: 'someone-else' })
    expect(await verifyBearer(`Bearer ${token(userClaims())}`, config(client))).toMatchObject({ reason: 'rejected' })
  })
  it.each([
    ['malformed', 'Bearer not-a-jwt'],
    ['not_bearer', 'Basic dXNlcjpwYXNz'],
    ['not_bearer', ''],
    ['not_user_token', `Bearer ${token(userClaims({ role: 'service_role' }))}`],
    ['expired', `Bearer ${token(userClaims({ exp: now() - 60 }))}`],
    ['wrong_issuer', `Bearer ${token(userClaims({ iss: 'https://abc.supabase.co/auth/v1' }))}`],
  ])('rejects %s before calling Supabase', async (reason, header) => {
    const { client, getUser } = fakeClient({ id: 'user-1' })
    expect(await verifyBearer(header, config(client))).toEqual({ kind: 'invalid', reason })
    expect(getUser).not.toHaveBeenCalled()
  })
})

describe('authenticateRequest', () => {
  beforeEach(() => {
    state.cookieUser = null
    state.cookieAal = 'aal1'
    state.authHeader = null
  })

  it('without an Authorization header uses the cookie session as before', async () => {
    state.cookieUser = { id: 'cookie-user' }
    state.cookieAal = 'aal2'
    const res = await authenticateRequest()
    expect(res).toMatchObject({ kind: 'user', via: 'cookie', user: { id: 'cookie-user' } })
    if (res.kind === 'user') expect(await res.isAal2()).toBe(true)
  })
  it('no cookie and no token → none', async () => {
    expect(await authenticateRequest()).toEqual({ kind: 'none' })
  })
  it('a bad bearer token is refused even when a cookie session exists (no fallback)', async () => {
    state.cookieUser = { id: 'cookie-user' }
    state.authHeader = 'Bearer garbage'
    expect(await authenticateRequest()).toEqual({ kind: 'invalid', reason: 'malformed' })
  })
  it('reads the header from the request when given', async () => {
    state.cookieUser = { id: 'cookie-user' }
    const req = { headers: new Headers({ authorization: 'Basic x' }) }
    expect(await authenticateRequest(req)).toEqual({ kind: 'invalid', reason: 'not_bearer' })
  })
})
