import { NextRequest, NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/api-auth'
import { logAdmin } from '@/lib/maintenance/audit'
import { isUuid, reviewModerationSchema } from '@/lib/validations/api'

/**
 * PATCH /api/admin/reviews/:id  { published: boolean }
 *
 * Review moderation (PRD F-04, Q14): a customer review is public (home-page testimonials,
 * GET /api/reviews) only after an admin publishes it here. Unpublishing hides it again.
 * Admin with MFA (aal2) only; every change is written to admin_audit_log.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi()
  if (!auth.ok) return auth.response
  const { userId: adminId, admin } = auth

  if (!isUuid((await params).id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  const parsed = reviewModerationSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Send { "published": true | false }' }, { status: 400 })
  }
  const { published } = parsed.data

  const { data: review } = await admin
    .from('reviews')
    .select('id, published, rating, subject_type')
    .eq('id', (await params).id)
    .maybeSingle()
  if (!review) return NextResponse.json({ error: 'Review not found' }, { status: 404 })
  if (review.published === published) return NextResponse.json({ ok: true, published, changed: false })

  const { error } = await admin.from('reviews').update({ published }).eq('id', review.id)
  if (error) {
    console.error('[admin/reviews/moderate]', error.code, error.hint)
    return NextResponse.json({ error: 'Could not update the review' }, { status: 500 })
  }

  await logAdmin(admin, adminId, {
    action: published ? 'review.publish' : 'review.unpublish',
    entity_type: 'review',
    entity_id: review.id,
    summary: `${published ? 'Published' : 'Unpublished'} a ${review.rating}-star ${review.subject_type} review`,
  })

  return NextResponse.json({ ok: true, published, changed: true })
}
