/** Choosing which published reviews the home-page testimonials section shows (T4.2). */

export interface PublicReview {
  id: string
  rating: number
  comment: string | null
  subject_type: 'project' | 'maintenance'
  created_at: string
  reviewer: string
}

const MAX_SHOWN = 6

/** Published reviews worth showing: with a comment, newest first, at most MAX_SHOWN. */
export function pickTestimonials(reviews: PublicReview[]): PublicReview[] {
  return reviews
    .filter((r) => typeof r.comment === 'string' && r.comment.trim().length > 0)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, MAX_SHOWN)
}
