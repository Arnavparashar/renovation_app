import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

// Chrome and client-only widgets are irrelevant here; we're checking the copy.
vi.mock('@/components/shared/Navigation', () => ({ MarketingNav: () => null, Footer: () => null }))
vi.mock('@/components/shared/BeforeAfterSlider', () => ({ BeforeAfterSlider: () => null }))

import ProjectsPage, { metadata } from './page'

describe('/projects page (audit row 14)', () => {
  const html = renderToStaticMarkup(ProjectsPage())
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const seo = JSON.stringify(metadata)

  it('says up front that these are illustrative stock-photo examples, not delivered projects', () => {
    expect(text).toContain('These are not photos of completed Renozo projects')
    expect(text).toMatch(/stock photograph/i)
    expect(text).toMatch(/illustrative/i)
  })

  it('does not present the examples as delivered or verified work', () => {
    for (const phrase of [
      'Real Homes',
      'Real Results',
      'Verified',
      'Case Ref',
      'completed turnkey',
      'delivered across',
    ]) {
      expect(text, phrase).not.toContain(phrase)
      expect(seo, phrase).not.toContain(phrase)
    }
  })

  it('makes no specific location claims', () => {
    for (const place of ['Greater Kailash', 'Sector 50', 'DLF Phase', 'South Delhi']) {
      expect(text, place).not.toContain(place)
    }
  })

  it('labels budget and timeline as illustrative', () => {
    expect(text).toContain('Illustrative budget')
    expect(text).toContain('Illustrative timeline')
    expect(text).not.toContain('Execution Time')
  })

  it('page metadata also says illustrative / not completed projects', () => {
    expect(seo).toMatch(/illustrative/i)
    expect(seo).toMatch(/not (photos of )?completed/i)
  })
})
