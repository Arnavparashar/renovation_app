import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { StatCard } from '@/components/ui/shared'
import { ReviewsList, type AdminReview } from './ReviewsList'

export const metadata: Metadata = { title: 'Reviews — Admin' }

/**
 * Review moderation (PRD F-04, Q14). Customer reviews start unpublished (migration 036); only the
 * ones published here appear in the home-page testimonials. The admin layout and middleware already
 * require an MFA-verified admin; the publish action re-checks that in its API route.
 */
export default async function AdminReviewsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin.from('user_profiles').select('role').eq('user_id', user.id).single()
  if (profile?.role !== 'admin') redirect('/homeowner/dashboard')

  const { data: rows } = await admin
    .from('reviews')
    .select(
      'id, rating, comment, subject_type, published, created_at, homeowner_id, booking_id, maintenance_request_id',
    )
    .order('created_at', { ascending: false })
    .limit(200)
  const list = rows ?? []

  const ids = (key: 'homeowner_id' | 'booking_id' | 'maintenance_request_id') =>
    Array.from(new Set(list.map((r) => r[key]).filter((v): v is string => Boolean(v))))
  const homeownerIds = ids('homeowner_id')
  const bookingIds = ids('booking_id')
  const requestIds = ids('maintenance_request_id')
  const [people, bookings, requests] = await Promise.all([
    homeownerIds.length
      ? admin.from('user_profiles').select('user_id, full_name').in('user_id', homeownerIds)
      : Promise.resolve({ data: [] as { user_id: string; full_name: string | null }[] }),
    bookingIds.length
      ? admin.from('bookings').select('id, booking_number, project_title').in('id', bookingIds)
      : Promise.resolve({ data: [] as { id: string; booking_number: string | null; project_title: string | null }[] }),
    requestIds.length
      ? admin.from('maintenance_requests').select('id, request_number').in('id', requestIds)
      : Promise.resolve({ data: [] as { id: string; request_number: string | null }[] }),
  ])
  const name = new Map((people.data ?? []).map((p) => [p.user_id, p.full_name]))
  const booking = new Map((bookings.data ?? []).map((b) => [b.id, b]))
  const request = new Map((requests.data ?? []).map((m) => [m.id, m.request_number]))

  const reviews: AdminReview[] = list.map((r) => {
    const b = r.booking_id ? booking.get(r.booking_id) : undefined
    const subject =
      r.subject_type === 'project'
        ? ['Project', b?.booking_number, b?.project_title].filter(Boolean).join(' · ')
        : ['Maintenance', r.maintenance_request_id ? request.get(r.maintenance_request_id) : null]
            .filter(Boolean)
            .join(' · ')
    return {
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      published: r.published,
      created_at: r.created_at,
      reviewer: name.get(r.homeowner_id) || 'Customer',
      subject,
      href: r.booking_id ? `/admin/projects/${r.booking_id}` : null,
    }
  })
  const waiting = reviews.filter((r) => !r.published).length

  return (
    <div className="p-6 lg:p-8 max-w-5xl space-y-6">
      <div>
        <h1 className="page-title">Reviews</h1>
        <p className="text-sm text-stone-500 mt-0.5">
          Customer reviews stay hidden until you publish them. Published reviews appear in the testimonials on the home
          page, with the customer&rsquo;s first name only.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Awaiting approval" value={waiting} icon={<Star size={18} />} />
        <StatCard label="Published" value={reviews.length - waiting} icon={<Star size={18} />} />
        <StatCard label="Total" value={reviews.length} icon={<Star size={18} />} />
      </div>

      <ReviewsList initialReviews={reviews} />
    </div>
  )
}
