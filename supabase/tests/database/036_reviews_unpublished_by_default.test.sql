-- 036: new reviews are unpublished until an admin approves them; only published ones are public.
-- Seed: one published review (homeowner, booking 4…002) and one unpublished (homeowner2, booking 4…003).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(7);

SELECT col_default_is('public', 'reviews', 'published', 'false', 'reviews.published defaults to false');

-- A review inserted without `published` (as POST /api/reviews does) is not public.
INSERT INTO reviews (booking_id, homeowner_id, contractor_id, rating, comment, subject_type)
VALUES ('40000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
        'c0000000-0000-4000-8000-000000000001', 4, 'Good progress so far.', 'project');
SELECT is((SELECT published FROM reviews WHERE booking_id = '40000000-0000-4000-8000-000000000001'),
  false, 'a new review starts unpublished');

-- Visitor: only the published review.
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);  -- a visitor has no user claims
SET LOCAL ROLE anon;
SELECT is((SELECT count(*)::int FROM public.reviews), 1, 'anon sees only the 1 published review');
SELECT is((SELECT count(*)::int FROM public.reviews WHERE NOT published), 0, 'anon sees no unpublished review');
RESET ROLE;

-- Homeowner2 sees the published review + their own unpublished one, not the homeowner's new one.
SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.reviews), 2, 'homeowner2 sees published + own unpublished');
RESET ROLE;

-- Admin with MFA sees all three.
SELECT set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.reviews), 3, 'admin (aal2) sees every review');
-- …and can publish one.
UPDATE public.reviews SET published = true WHERE booking_id = '40000000-0000-4000-8000-000000000001';
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);  -- a visitor has no user claims
SET LOCAL ROLE anon;
SELECT is((SELECT count(*)::int FROM public.reviews), 2, 'after an admin publishes it, the public sees 2');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
