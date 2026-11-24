import { describe, expect, it } from 'vitest'
import { pickTestimonials, type PublicReview } from './testimonials'

const review = (id: string, comment: string | null, created_at: string, rating = 5): PublicReview => ({
  id,
  rating,
  comment,
  subject_type: 'project',
  created_at,
  reviewer: 'Asha',
})

describe('pickTestimonials', () => {
  it('keeps only reviews with a written comment, newest first', () => {
    const picked = pickTestimonials([
      review('old', 'Great work', '2026-01-01'),
      review('empty', '   ', '2026-06-01'),
      review('none', null, '2026-07-01'),
      review('new', 'Superb finish', '2026-09-01'),
    ])
    expect(picked.map((r) => r.id)).toEqual(['new', 'old'])
  })

  it('shows at most six', () => {
    const many = Array.from({ length: 10 }, (_, i) => review(`r${i}`, 'Good', `2026-01-${String(i + 10)}`))
    expect(pickTestimonials(many)).toHaveLength(6)
  })

  it('returns nothing when there are no usable reviews (the section is then hidden)', () => {
    expect(pickTestimonials([])).toEqual([])
    expect(pickTestimonials([review('x', '', '2026-01-01')])).toEqual([])
  })
})
