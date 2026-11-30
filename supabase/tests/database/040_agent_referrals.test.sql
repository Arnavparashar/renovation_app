-- 040: referral agents. Seed (supabase/seed.sql): agent@ (f…01, lead …11 + pending commission 7500),
-- agent2@ (f…02, lead …12, no commission), applicant@ (f…03, pending application), homeowner@ (d…01),
-- homeowner2@ (d…02), contractor@ (c…01), admin@ (a…01).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(37);

-- ── Schema ──────────────────────────────────────────────────────────────────
SELECT ok('agent' = ANY (enum_range(NULL::user_role)::text[]), 'user_role has agent');
SELECT has_column('public', 'renovation_requests', 'referred_by_agent_id', 'lead links to the referring agent');
SELECT col_default_is('public', 'agent_commissions', 'commission_type', 'fixed', 'commission_type defaults to fixed');
SELECT throws_ok(
  $$INSERT INTO renovation_requests (city, locality, property_type, full_name, mobile, referred_by_agent_id)
    VALUES ('Noida', 'Sector 1', '2BHK', 'No Consent', '9111111111', 'f0000000-0000-4000-8000-000000000001')$$,
  '23514', NULL, 'a referred lead without client consent is rejected');
SELECT throws_ok(
  $$INSERT INTO agent_commissions (agent_id, renovation_request_id, amount)
    VALUES ('f0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000011', 5000)$$,
  '23514', NULL, 'a commission must go to the agent who referred the lead');
SELECT ok(NOT has_function_privilege('anon', 'public.get_agent_referrals()', 'EXECUTE'), 'anon cannot list referrals');
SELECT ok(NOT has_function_privilege('anon',
  'public.submit_agent_referral(text, text, ncr_city, text, property_type, renovation_scope[], text, boolean)', 'EXECUTE'),
  'anon cannot submit referrals');

-- ── Agent 1 ─────────────────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT results_eq($$SELECT id FROM public.get_agent_referrals()$$,
  $$VALUES ('10000000-0000-4000-8000-000000000011'::uuid)$$, 'agent sees exactly their own referral');
SELECT is((SELECT commission_amount FROM public.get_agent_referrals()), 7500.00::numeric,
  'agent sees the commission on their referral');
SELECT is((SELECT count(*)::int FROM public.renovation_requests), 0,
  'agent has no direct read on renovation_requests (no other customers'' data, no admin fields)');
SELECT is((SELECT count(*)::int FROM public.agent_commissions), 1, 'agent reads their own commission');
SELECT is((SELECT count(*)::int FROM public.agent_applications), 1, 'agent reads only their own application');
-- Cannot change a commission.
UPDATE public.agent_commissions SET amount = 99999, status = 'paid';
SELECT throws_ok(
  $$INSERT INTO public.agent_commissions (agent_id, renovation_request_id, amount)
    VALUES ('f0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 9000)$$,
  '42501', NULL, 'agent cannot create a commission');
SELECT throws_ok(
  $$INSERT INTO public.renovation_requests (city, locality, property_type, full_name, mobile,
      referred_by_agent_id, client_contact_consent, client_contact_consent_at)
    VALUES ('Noida', 'Sector 2', '2BHK', 'Direct Insert', '9222222222',
      'f0000000-0000-4000-8000-000000000001', true, now())$$,
  '42501', NULL, 'agent cannot insert a lead directly (only through submit_agent_referral)');
-- Submitting needs the client's consent.
SELECT throws_ok(
  $$SELECT * FROM public.submit_agent_referral('New Client', '9333333333', 'Delhi', 'Dwarka', '2BHK',
      '{painting}', NULL, false)$$,
  'HS422', NULL, 'referral without client consent is refused');
SELECT throws_ok(
  $$SELECT * FROM public.submit_agent_referral('New Client', '12345', 'Delhi', 'Dwarka', '2BHK',
      '{painting}', NULL, true)$$,
  'HS422', NULL, 'referral with an invalid mobile number is refused');
SELECT lives_ok(
  $$SELECT * FROM public.submit_agent_referral('New Client', '9333333333', 'Delhi', 'Dwarka', '2BHK',
      '{painting}', 'Wants a quote', true)$$,
  'agent submits a client with consent');
SELECT is((SELECT count(*)::int FROM public.get_agent_referrals()), 2, 'the new referral is listed for the agent');
SELECT throws_ok($$UPDATE public.user_profiles SET role = 'homeowner' WHERE user_id = auth.uid()$$,
  '42501', NULL, 'agent cannot change their own role');
RESET ROLE;

SELECT is((SELECT amount FROM agent_commissions WHERE renovation_request_id = '10000000-0000-4000-8000-000000000011'),
  7500.00::numeric, 'the agent''s update did not change the commission amount');
SELECT is((SELECT status::text FROM agent_commissions WHERE renovation_request_id = '10000000-0000-4000-8000-000000000011'),
  'pending', 'the agent''s update did not change the commission status');
SELECT ok((SELECT client_contact_consent AND client_contact_consent_at IS NOT NULL
                  AND referred_by_agent_id = 'f0000000-0000-4000-8000-000000000001' AND status = 'new'
             FROM renovation_requests WHERE full_name = 'New Client'),
  'the submitted lead records the agent, consent and timestamp, status new');

-- ── Agent 2 cannot see agent 1's data ───────────────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT results_eq($$SELECT id FROM public.get_agent_referrals()$$,
  $$VALUES ('10000000-0000-4000-8000-000000000012'::uuid)$$, 'agent2 sees only their own referral, not agent1''s');
SELECT is((SELECT count(*)::int FROM public.agent_commissions), 0, 'agent2 sees no commission of agent1');
RESET ROLE;

-- ── Customer ────────────────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.agent_commissions), 0, 'customer sees no commissions');
SELECT is((SELECT count(*)::int FROM public.agent_applications), 0, 'customer sees no agent applications');
SELECT is((SELECT count(*)::int FROM public.get_agent_referrals()), 0, 'customer gets no referrals');
SELECT is((SELECT count(*)::int FROM public.renovation_requests WHERE referred_by_agent_id IS NOT NULL), 0,
  'customer sees no referred leads');
SELECT throws_ok($$UPDATE public.user_profiles SET role = 'agent' WHERE user_id = auth.uid()$$,
  '42501', NULL, 'customer cannot make themselves an agent');
SELECT throws_ok(
  $$SELECT * FROM public.submit_agent_referral('X', '9444444444', 'Delhi', 'Saket', '2BHK', '{painting}', NULL, true)$$,
  '42501', NULL, 'customer cannot submit referrals');
SELECT throws_ok(
  $$SELECT public.review_agent_application(
      'ffffffff-0000-4000-8000-000000000000', true)$$,
  '42501', NULL, 'customer cannot approve applications');
RESET ROLE;

-- ── Homeowner2 applies ──────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$INSERT INTO public.agent_applications (user_id, full_name, phone, status)
    VALUES ('d0000000-0000-4000-8000-000000000002', 'Hema Homeowner', '9000000004', 'approved')$$,
  '42501', NULL, 'an applicant cannot approve their own application');
SELECT lives_ok(
  $$INSERT INTO public.agent_applications (user_id, full_name, phone)
    VALUES ('d0000000-0000-4000-8000-000000000002', 'Hema Homeowner', '9000000004')$$,
  'a homeowner applies to become an agent');
RESET ROLE;

-- ── Contractor ──────────────────────────────────────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"c0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.agent_commissions) + (SELECT count(*)::int FROM public.agent_applications),
  0, 'contractor sees no agent data');
RESET ROLE;

-- ── Admin (MFA) approves the pending applicant ──────────────────────────────
SELECT set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.agent_applications), 4, 'admin sees every application');
SELECT is(public.review_agent_application(
            (SELECT id FROM public.agent_applications WHERE user_id = 'f0000000-0000-4000-8000-000000000003'), true),
  'approved'::agent_application_status, 'admin approves the pending application');
RESET ROLE;
SELECT is((SELECT role::text FROM user_profiles WHERE user_id = 'f0000000-0000-4000-8000-000000000003'), 'agent',
  'approval makes the applicant an agent');

SELECT * FROM finish();
ROLLBACK;
