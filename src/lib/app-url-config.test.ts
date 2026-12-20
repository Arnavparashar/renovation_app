import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// app-url.config.js is CommonJS (next.config.js can't import TypeScript).
const { resolveAppUrl, devOrigins } = createRequire(import.meta.url)('../../app-url.config.js') as {
  resolveAppUrl: (env: Record<string, string | undefined>) => string
  devOrigins: (env: Record<string, string | undefined>) => string[]
}

describe('resolveAppUrl (audit row 38)', () => {
  it('fails a production deploy when the URL is missing or blank', () => {
    expect(() => resolveAppUrl({ VERCEL_ENV: 'production' })).toThrow(/must be set/)
    expect(() => resolveAppUrl({ VERCEL_ENV: 'production', NEXT_PUBLIC_APP_URL: '   ' })).toThrow(/must be set/)
  })

  it.each([
    'http://localhost:3000',
    'https://localhost',
    'http://127.0.0.1:3000',
    'http://0.0.0.0:3000',
    'http://[::1]:3000',
    'HTTP://LOCALHOST:3000',
  ])('fails a production deploy pointing at %s', (url) => {
    expect(() => resolveAppUrl({ VERCEL_ENV: 'production', NEXT_PUBLIC_APP_URL: url })).toThrow(/localhost/)
  })

  it('does not mistake a real domain that merely starts with "localhost" for localhost', () => {
    expect(resolveAppUrl({ VERCEL_ENV: 'production', NEXT_PUBLIC_APP_URL: 'https://localhost-reno.example' })).toBe(
      'https://localhost-reno.example',
    )
  })

  it('requires https in production', () => {
    expect(() => resolveAppUrl({ VERCEL_ENV: 'production', NEXT_PUBLIC_APP_URL: 'http://renozo.example' })).toThrow(
      /https/,
    )
  })

  it('accepts a real https domain in production', () => {
    expect(resolveAppUrl({ VERCEL_ENV: 'production', NEXT_PUBLIC_APP_URL: 'https://renozo.example' })).toBe(
      'https://renozo.example',
    )
  })

  it('keeps the explicit URL on previews, else uses the deployment URL', () => {
    expect(resolveAppUrl({ VERCEL_ENV: 'preview', NEXT_PUBLIC_APP_URL: 'https://staging.renozo.example' })).toBe(
      'https://staging.renozo.example',
    )
    expect(resolveAppUrl({ VERCEL_ENV: 'preview', VERCEL_URL: 'renozo-git-x.vercel.app' })).toBe(
      'https://renozo-git-x.vercel.app',
    )
  })

  it('keeps the localhost default for local development and CI', () => {
    expect(resolveAppUrl({})).toBe('http://localhost:3000')
    expect(resolveAppUrl({ NODE_ENV: 'production' })).toBe('http://localhost:3000')
    expect(resolveAppUrl({ NEXT_PUBLIC_APP_URL: 'http://localhost:3100' })).toBe('http://localhost:3100')
  })

  it('only allows the localhost Server Actions origin outside Vercel production', () => {
    expect(devOrigins({ VERCEL_ENV: 'production' })).toEqual([])
    expect(devOrigins({ VERCEL_ENV: 'preview' })).toEqual(['localhost:3000'])
    expect(devOrigins({})).toEqual(['localhost:3000'])
  })
})
