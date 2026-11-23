-- 035: a contractor's profile (name, phone, email) is readable only by the contractor, admins
-- (aal2), and homeowners with a booking assigned to that contractor.
-- Uses the seed (supabase/seed.sql):
--   contractor  c0000000-…-001
--   admin       a0000000-…-001
--   homeowner   d0000000-…-001  has bookings assigned to the contractor
--   homeowner2  d0000000-…-002  signed in, NO booking with the contractor
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(12);

-- Fixtures exist as expected.
SELECT is((SELECT count(*)::int FROM bookings
            WHERE homeowner_id = 'd0000000-0000-4000-8000-000000000001'
              AND contractor_id = 'c0000000-0000-4000-8000-000000000001'), 2,
  'fixture: homeowner has 2 bookings assigned to the contractor');
SELECT is((SELECT count(*)::int FROM bookings
            WHERE homeowner_id = 'd0000000-0000-4000-8000-000000000002'
              AND contractor_id = 'c0000000-0000-4000-8000-000000000001'), 0,
  'fixture: homeowner2 has no booking with the contractor');

-- Reads the contractor's row as the given user; returns 'phone|email' or NULL if invisible.
CREATE FUNCTION pg_temp.contractor_row_as(p_sub uuid, p_aal text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE r text;
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_sub, 'role', 'authenticated', 'aal', p_aal)::text, true);
  SET LOCAL ROLE authenticated;
  SELECT phone || '|' || email INTO r FROM public.user_profiles
    WHERE user_id = 'c0000000-0000-4000-8000-000000000001';
  RESET ROLE;
  RETURN r;
END $$;

SELECT is(pg_temp.contractor_row_as('c0000000-0000-4000-8000-000000000001', 'aal1'),
  '9000000002|contractor@example.test', 'the contractor sees their own phone and email');
SELECT is(pg_temp.contractor_row_as('a0000000-0000-4000-8000-000000000001', 'aal2'),
  '9000000002|contractor@example.test', 'an admin with MFA (aal2) sees the contractor');
SELECT is(pg_temp.contractor_row_as('a0000000-0000-4000-8000-000000000001', 'aal1'),
  NULL, 'an admin WITHOUT MFA (aal1) does not see the contractor');
SELECT is(pg_temp.contractor_row_as('d0000000-0000-4000-8000-000000000001', 'aal1'),
  '9000000002|contractor@example.test', 'a homeowner with an assigned booking sees the contractor');
SELECT is(pg_temp.contractor_row_as('d0000000-0000-4000-8000-000000000002', 'aal1'),
  NULL, 'a signed-in homeowner with no booking with the contractor does NOT see them');
SELECT is(pg_temp.contractor_row_as('f0000000-0000-4000-8000-0000000000ff', 'aal1'),
  NULL, 'a signed-in user with no profile at all does NOT see the contractor');

-- Visitor (anon).
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);  -- a visitor has no user claims
SET LOCAL ROLE anon;
-- Since 037 a visitor has no SELECT grant on user_profiles at all: the query is denied (stricter
-- than "no rows").
SELECT throws_ok('SELECT count(*) FROM public.user_profiles', '42501', NULL, 'anon cannot read profiles at all');
RESET ROLE;

-- Homeowner2 still sees exactly their own row, and nobody else's.
SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT array_agg(user_id::text) FROM public.user_profiles),
  ARRAY['d0000000-0000-4000-8000-000000000002'], 'homeowner2 sees only their own profile');
RESET ROLE;

-- The homeowner sees their own row and the contractor's, but not homeowner2 or the admin.
SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT array_agg(user_id::text ORDER BY user_id) FROM public.user_profiles),
  ARRAY['c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001'],
  'homeowner sees own profile + assigned contractor only');
RESET ROLE;

-- A booking assigned later makes the contractor visible to homeowner2.
INSERT INTO bookings (homeowner_id, contractor_id, service_category, booking_type, status, description,
  address, city, scheduled_date, scheduled_time, total_amount)
VALUES ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Plumbing', 'instant',
  'assigned', 'Test booking for visibility', 'Saket, New Delhi', 'Delhi', CURRENT_DATE, '10:00', 1000);
SELECT is(pg_temp.contractor_row_as('d0000000-0000-4000-8000-000000000002', 'aal1'),
  '9000000002|contractor@example.test', 'once a booking is assigned, homeowner2 sees the contractor');

SELECT * FROM finish();
ROLLBACK;
