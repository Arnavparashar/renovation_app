'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmptyState, StarRating } from '@/components/ui/shared'
import { formatDate } from '@/lib/utils'

export interface AdminReview {
  id: string
  rating: number
  comment: string | null
  published: boolean
  created_at: string
  reviewer: string
  subject: string
  href: string | null
}

type Filter = 'waiting' | 'published' | 'all'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'waiting', label: 'Awaiting approval' },
  { key: 'published', label: 'Published' },
  { key: 'all', label: 'All' },
]
const matches = (f: Filter, r: AdminReview) => (f === 'all' ? true : f === 'published' ? r.published : !r.published)

function ReviewCard({ review, onChange }: { review: AdminReview; onChange: (r: AdminReview) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function setPublished(published: boolean) {
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error ?? 'Could not update the review')
      onChange({ ...review, published })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 border border-ink-900/15 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink-900">{review.reviewer}</p>
            <Badge variant={review.published ? 'emerald' : 'amber'}>
              {review.published ? 'Published' : 'Awaiting approval'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {review.href ? (
              <Link href={review.href} className="text-cobalt-600 hover:underline">
                {review.subject}
              </Link>
            ) : (
              review.subject
            )}{' '}
            · {formatDate(review.created_at)}
          </p>
        </div>
        <StarRating rating={review.rating} size="sm" showValue />
      </div>
      {review.comment ? (
        <p className="border-t border-ink-900/10 pt-3 text-sm leading-relaxed text-stone-700">
          &ldquo;{review.comment}&rdquo;
        </p>
      ) : (
        <p className="border-t border-ink-900/10 pt-3 text-xs text-stone-400">Rating only, no comment.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {review.published ? (
          <Button
            size="sm"
            variant="secondary"
            loading={saving}
            leftIcon={<EyeOff size={14} />}
            onClick={() => setPublished(false)}
          >
            Unpublish
          </Button>
        ) : (
          <Button
            size="sm"
            variant="emerald"
            loading={saving}
            leftIcon={<Eye size={14} />}
            onClick={() => setPublished(true)}
          >
            Publish
          </Button>
        )}
        {error && (
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

export function ReviewsList({ initialReviews }: { initialReviews: AdminReview[] }) {
  const [reviews, setReviews] = useState(initialReviews)
  const [filter, setFilter] = useState<Filter>('waiting')
  const shown = reviews.filter((r) => matches(filter, r))

  return (
    <div className="space-y-4">
      <div aria-label="Filter reviews" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`coarse:min-h-11 border px-3 py-1.5 text-xs font-medium ${
              filter === f.key ? 'border-ink-900 bg-ink-900 text-white' : 'border-ink-900/20 bg-white text-ink-700'
            }`}
          >
            {f.label} ({reviews.filter((r) => matches(f.key, r)).length})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<Star size={22} />}
          title={filter === 'waiting' ? 'Nothing waiting for approval' : 'No reviews here'}
          description="Customers can review a project or a maintenance service once it is completed."
        />
      ) : (
        <div className="space-y-3">
          {shown.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              onChange={(u) => setReviews((all) => all.map((x) => (x.id === u.id ? u : x)))}
            />
          ))}
        </div>
      )}
    </div>
  )
}
