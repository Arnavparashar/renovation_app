/**
 * T8.5 integration: the real middleware and the real /agent page with real website sessions
 * (cookies minted by @supabase/ssr) against a LOCAL stack. See src/test/local-supabase.ts.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { NextRequest } from 'next/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { IT, IT_ENABLED, sessionCookies, useLocalStackEnv } from '@/test/local-supabase'

const jar = vi.hoisted(() => ({ cookies: [] as { name: string; value: string }[] }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => jar.cookies, set: () => {} }),
}))
const nav = vi.hoisted(() => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT:${to}`)
  }),
}))
vi.mock('next/navigation', () => nav)

import { middleware } from '@/middleware'

import AgentPage from './page'

const request = (path: string, cookies: { name: string; value: string }[]) => {
  const req = new NextRequest(new URL(path, 'http://localhost:3000'))
  cookies.forEach(({ name, value }) => req.cookies.set(name, value))
  return req
}
const location = (res: Response) => {
  const to = res.headers.get('location')
  return to ? new URL(to).pathname : null
}

describe.skipIf(!IT_ENABLED)('agent role on the website (T8.5, real sessions)', () => {
  let agent: { name: string; value: string }[]
  let homeowner: { name: string; value: string }[]

  beforeAll(async () => {
    useLocalStackEnv()
    expect(IT.url).toMatch(/^http:\/\/(127\.0\.0\.1|localhost)/)
    agent = await sessionCookies('agent@example.test')
    homeowner = await sessionCookies('homeowner@example.test')
  })

  it('middleware: an agent is sent from the homeowner portal to /agent, and may open /agent', async () => {
    expect(location(await middleware(request('/homeowner/dashboard', agent)))).toBe('/agent')
    expect(location(await middleware(request('/admin/dashboard', agent)))).toBe('/agent')
    expect(location(await middleware(request('/agent', agent)))).toBeNull()
  })

  it('middleware: a homeowner cannot open /agent; a visitor is sent to login', async () => {
    expect(location(await middleware(request('/agent', homeowner)))).toBe('/homeowner/dashboard')
    expect(location(await middleware(request('/agent', [])))).toBe('/login')
  })

  it("the /agent page shows the agent's own clients and earnings, read with their session", async () => {
    jar.cookies = agent
    const html = renderToStaticMarkup(await AgentPage())
    expect(html).toContain('Rohit Client') // agent@'s referral (seed)
    expect(html).toContain('₹7,500')
    expect(html).not.toContain('Sunita Client') // agent2@'s referral
  })

  it('the /agent page sends a non-agent to their own home', async () => {
    jar.cookies = homeowner
    await expect(AgentPage()).rejects.toThrow('REDIRECT:/homeowner/dashboard')
  })
})

describe.runIf(!IT_ENABLED)('agent role integration', () => {
  it.skip('skipped: set RENOZO_IT_* to a LOCAL Supabase stack to run them', () => {})
})
