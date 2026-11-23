import { describe, expect, it, vi } from 'vitest'
import { googleProviderStatus } from './google'

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

describe('googleProviderStatus', () => {
  it('asks the public Auth settings endpoint with the anon key', async () => {
    const f = reply(200, { external: { google: true } })
    await googleProviderStatus('https://abc.supabase.co/', 'anon-key', f)
    expect(f).toHaveBeenCalledWith('https://abc.supabase.co/auth/v1/settings', {
      headers: { apikey: 'anon-key' },
      cache: 'no-store',
    })
  })

  it('reports enabled / disabled from external.google', async () => {
    expect(await googleProviderStatus('https://x', 'k', reply(200, { external: { google: true } }))).toBe('enabled')
    expect(await googleProviderStatus('https://x', 'k', reply(200, { external: { google: false } }))).toBe('disabled')
  })

  it('reports unreachable when the request itself fails', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await googleProviderStatus('https://x', 'k', f)).toBe('unreachable')
  })

  it('reports unknown (and so does not block) on an error status or an unexpected body', async () => {
    expect(await googleProviderStatus('https://x', 'k', reply(500, {}))).toBe('unknown')
    expect(await googleProviderStatus('https://x', 'k', reply(200, { external: {} }))).toBe('unknown')
    const notJson = vi.fn(async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch
    expect(await googleProviderStatus('https://x', 'k', notJson)).toBe('unknown')
  })
})
