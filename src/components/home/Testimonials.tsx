'use client'

import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { Reveal } from '@/components/motion/Reveal'
import { SectionHeading } from './SectionHeading'
import { Hl } from './Hl'
import { pickTestimonials, type PublicReview } from '@/lib/reviews/testimonials'

/**
 * Testimonials from real customers (PRD F-04, BUILD-PLAN T4.2).
 * Shows only PUBLISHED reviews that have a written comment, via the public GET /api/reviews
 * (reviewer reduced to a first name). Loaded in the browser so the home page stays static and the
 * build never reads the database. Renders nothing while loading, on error, or when there are none.
 */

function Stars({ rating }: { rating: number }) {
  const r = Math.max(0, Math.min(5, Math.round(rating)))
  return (
    <div className="flex gap-0.5" role="img" aria-label={`Rated ${r} out of 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          size={16}
          aria-hidden
          className={i < r ? 'fill-cobalt-500 text-cobalt-500' : 'fill-transparent text-ink-900/25'}
        />
      ))}
    </div>
  )
}

export function Testimonials() {
  const [reviews, setReviews] = useState<PublicReview[]>([])

  useEffect(() => {
    let cancelled = false
    fetch('/api/reviews')
      .then((res) => (res.ok ? res.json() : { reviews: [] }))
      .then((d: { reviews?: PublicReview[] }) => {
        if (!cancelled) setReviews(pickTestimonials(d.reviews ?? []))
      })
      .catch(() => {
        /* no testimonials on error */
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (reviews.length === 0) return null

  return (
    <section aria-labelledby="testimonials-heading" className="border-b-2 border-ink-900 bg-white py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
        <SectionHeading
          eyebrow="Testimonials"
          title={
            <span id="testimonials-heading">
              What our <Hl>customers</Hl> say
            </span>
          }
          body="Reviews from homeowners after their project or service was completed."
        />
        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {reviews.map((r, i) => (
            <li key={r.id} className="h-full">
              <Reveal className="h-full" delay={i * 0.06}>
                <figure className="flex h-full flex-col border-2 border-ink-900 bg-paper-100 p-6">
                  <Stars rating={r.rating} />
                  <blockquote className="mt-4 flex-1 whitespace-pre-line text-[0.95rem] leading-relaxed text-ink-900">
                    “{r.comment!.trim()}”
                  </blockquote>
                  <figcaption className="mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-900/60">
                    {r.reviewer} · {r.subject_type === 'maintenance' ? 'Home maintenance' : 'Renovation'}
                  </figcaption>
                </figure>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
