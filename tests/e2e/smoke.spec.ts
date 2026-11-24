import { expect, test } from '@playwright/test'

// Smoke tests (T3.2): public pages render, the lead form validates input, the admin portal is
// gated, and security headers are sent. No backend data is needed (see playwright.config.ts).

test.describe('public pages', () => {
  for (const [path, name] of [
    ['/', 'home'],
    ['/services', 'services'],
    ['/contact', 'contact'],
  ] as const) {
    test(`${name} page loads`, async ({ page }) => {
      const res = await page.goto(path)
      expect(res?.status()).toBe(200)
      await expect(page).toHaveTitle(/HomeServe/)
      await expect(page.locator('h1').first()).toBeVisible()
    })
  }

  test('the testimonials section stays hidden when there are no published reviews', async ({ page }) => {
    // E2E runs against a placeholder Supabase, so /api/reviews has nothing to return.
    const reviews = page.waitForResponse((r) => r.url().endsWith('/api/reviews'))
    await page.goto('/')
    await reviews
    await expect(page.getByRole('heading', { name: /What our customers say/ })).toHaveCount(0)
  })

  test('responses carry the security headers', async ({ request }) => {
    const res = await request.get('/')
    const h = res.headers()
    expect(h['x-frame-options']).toBe('DENY')
    expect(h['x-content-type-options']).toBe('nosniff')
    expect(h['strict-transport-security']).toContain('max-age=')
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
  })
})

test.describe('lead form (/get-started)', () => {
  test('blocks Continue until the required fields are valid', async ({ page }) => {
    await page.goto('/get-started')
    const next = page.getByRole('button', { name: /Continue/ })
    await expect(next).toBeDisabled()

    await page.getByRole('button', { name: 'Noida', exact: true }).click()
    await page
      .getByPlaceholder(/sector|locality/i)
      .first()
      .fill('Sector 62')
    await page.getByRole('button', { name: '3BHK', exact: true }).first().click()
    await expect(next).toBeEnabled()

    // An implausible size shows an error and blocks the form again.
    await page.getByLabel('Total area').fill('10')
    await expect(page.getByText(/Total area should be between/)).toBeVisible()
    await expect(next).toBeDisabled()
  })

  test('the lead API rejects an invalid submission with 400', async ({ request }) => {
    const res = await request.post('/api/renovation-requests', { data: { city: 'Mumbai' } })
    expect(res.status()).toBe(400)
  })
})

test.describe('access control', () => {
  test('signed-out visitors are sent from /admin to the login page', async ({ page }) => {
    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Fdashboard/)
  })

  test('signed-out visitors are sent from the homeowner portal to the login page', async ({ page }) => {
    await page.goto('/homeowner/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('admin APIs refuse anonymous callers', async ({ request }) => {
    const res = await request.post('/api/quotations', { data: {} })
    expect(res.status()).toBe(401)
  })
})
