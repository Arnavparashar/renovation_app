/**
 * Resolves NEXT_PUBLIC_APP_URL for next.config.js (audit row 38).
 *
 * Plain CommonJS because next.config.js can't import TypeScript. A Vercel *production* deploy fails
 * the build if the URL is missing, is a localhost address, or isn't https, so a production build can
 * never ship localhost links in emails, the sitemap or canonical URLs. Previews fall back to the
 * deployment's own URL. Local development and CI keep the old `http://localhost:3000` default.
 */
const LOCAL_URL = 'http://localhost:3000'
const LOCAL_HOST = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?=[:/]|$)/i

function resolveAppUrl(env) {
  const url = (env.NEXT_PUBLIC_APP_URL || '').trim()

  if (env.VERCEL_ENV === 'production') {
    if (!url) {
      throw new Error('NEXT_PUBLIC_APP_URL must be set (https, your real domain) for production deploys.')
    }
    if (LOCAL_HOST.test(url)) {
      throw new Error(`NEXT_PUBLIC_APP_URL points at localhost (${url}); set the real domain for production deploys.`)
    }
    if (!/^https:\/\//i.test(url)) {
      throw new Error(`NEXT_PUBLIC_APP_URL must start with https:// for production deploys (got ${url}).`)
    }
    return url
  }

  if (url) return url
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_URL) return `https://${env.VERCEL_URL}`
  return LOCAL_URL
}

/** Dev-only origin for Server Actions; never allowed on a Vercel production deploy. */
function devOrigins(env) {
  return env.VERCEL_ENV === 'production' ? [] : ['localhost:3000']
}

module.exports = { resolveAppUrl, devOrigins }
