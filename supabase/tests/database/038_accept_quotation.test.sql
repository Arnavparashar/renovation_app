-- 038: public.accept_quotation() accepts a quotation in ONE transaction (BUILD-PLAN T2.1a).
-- Checks: the happy path writes all four steps; a second accept is refused (HS409) and writes
-- nothing; a failure part-way (bad milestone) leaves no partial state; empty milestones are refused
-- (HS422); only service_role may execute the function. Local DB only; everything rolls back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(17);

-- Fixtures: a customer, a lead and two sent quotations.
INSERT INTO auth.users (id, email) VALUES ('0380a000-0000-4000-8000-000000000001', 't038@example.test');
INSERT INTO public.renovation_requests (id, request_number, city, locality, property_type, full_name, mobile, status)
VALUES ('0380b000-0000-4000-8000-000000000001', 'T038-L1', 'Noida', 'Sector 50', '2BHK', 'Test', '9000000000', 'quote_sent'),
       ('0380b000-0000-4000-8000-000000000002', 'T038-L2', 'Noida', 'Sector 51', '2BHK', 'Test', '9000000000', 'quote_sent');
INSERT INTO public.quotations (id, quotation_number, request_id, customer_name, customer_mobile, project_address,
                               project_title, project_scope, total_amount, status)
VALUES ('0380c000-0000-4000-8000-000000000001', 'T038-Q1', '0380b000-0000-4000-8000-000000000001', 'Test',
        '9000000000', '12 Main Road, Noida', 'Kitchen remodel', 'Full kitchen', 100000, 'sent'),
       ('0380c000-0000-4000-8000-000000000002', 'T038-Q2', '0380b000-0000-4000-8000-000000000002', 'Test',
        '9000000000', '14 Main Road, Noida', 'Bathroom', NULL, 50000, 'viewed');

CREATE TEMP TABLE ms (v jsonb) ON COMMIT DROP;
INSERT INTO ms VALUES ('[
  {"milestone_number":1,"title":"Advance Payment","description":"On acceptance","percentage":30,"amount":30000,"notes":"On acceptance"},
  {"milestone_number":2,"title":"Work in Progress","description":null,"percentage":40,"amount":40000,"notes":null},
  {"milestone_number":3,"title":"Completion & Handover","description":null,"percentage":30,"amount":30000,"notes":null}
]');

-- 1. Happy path.
SELECT lives_ok($$
  SELECT public.accept_quotation('0380c000-0000-4000-8000-000000000001', '0380a000-0000-4000-8000-000000000001',
                                 'HSP-T038-0001', 'Noida', (SELECT v FROM ms))
$$, 'accepting a sent quotation succeeds');
SELECT is((SELECT status::text FROM quotations WHERE id = '0380c000-0000-4000-8000-000000000001'), 'accepted',
  'quotation is accepted');
SELECT isnt((SELECT accepted_at FROM quotations WHERE id = '0380c000-0000-4000-8000-000000000001'), NULL,
  'accepted_at is set');
SELECT results_eq($$
  SELECT homeowner_id, booking_type::text, status::text, total_amount, city, description, quotation_id, request_id
    FROM bookings WHERE booking_number = 'HSP-T038-0001'
$$, $$ VALUES ('0380a000-0000-4000-8000-000000000001'::uuid, 'project', 'payment_pending', 100000::numeric, 'Noida',
               'Full kitchen', '0380c000-0000-4000-8000-000000000001'::uuid, '0380b000-0000-4000-8000-000000000001'::uuid) $$,
  'one project booking with the quotation''s stored values');
SELECT results_eq($$
  SELECT m.milestone_number::int, m.title, m.percentage::int, m.amount, m.status::text
    FROM milestones m JOIN bookings b ON b.id = m.booking_id
   WHERE b.booking_number = 'HSP-T038-0001' ORDER BY 1
$$, $$ VALUES (1, 'Advance Payment', 30, 30000::numeric, 'pending'),
              (2, 'Work in Progress', 40, 40000::numeric, 'pending'),
              (3, 'Completion & Handover', 30, 30000::numeric, 'pending') $$,
  'exactly the given milestones (the 031 trigger adds none)');
SELECT is((SELECT status::text FROM renovation_requests WHERE id = '0380b000-0000-4000-8000-000000000001'), 'won',
  'lead is won');
SELECT isnt((SELECT won_at FROM renovation_requests WHERE id = '0380b000-0000-4000-8000-000000000001'), NULL,
  'won_at is set');

-- 2. A second accept (double click) is refused and writes nothing.
SELECT throws_ok($$
  SELECT public.accept_quotation('0380c000-0000-4000-8000-000000000001', '0380a000-0000-4000-8000-000000000001',
                                 'HSP-T038-0002', 'Noida', (SELECT v FROM ms))
$$, 'HS409', NULL, 'accepting an already accepted quotation raises HS409');
SELECT is((SELECT count(*)::int FROM bookings WHERE quotation_id = '0380c000-0000-4000-8000-000000000001'), 1,
  'still exactly one booking for that quotation');

-- 3. A failure part-way (milestone 2 has no title) rolls back every step.
SELECT throws_ok($$
  SELECT public.accept_quotation('0380c000-0000-4000-8000-000000000002', '0380a000-0000-4000-8000-000000000001',
                                 'HSP-T038-0003', 'Noida',
                                 '[{"milestone_number":1,"title":"Advance","percentage":30,"amount":15000},
                                   {"milestone_number":2,"title":null,"percentage":70,"amount":35000}]')
$$, '23502', NULL, 'a bad milestone makes the call fail');
SELECT is((SELECT status::text FROM quotations WHERE id = '0380c000-0000-4000-8000-000000000002'), 'viewed',
  'quotation is still open after the failure');
SELECT is((SELECT count(*)::int FROM bookings WHERE booking_number = 'HSP-T038-0003'), 0,
  'no booking left behind');
SELECT is((SELECT status::text FROM renovation_requests WHERE id = '0380b000-0000-4000-8000-000000000002'),
  'quote_sent', 'lead unchanged');

-- 4. Empty milestones are refused before anything is written.
SELECT throws_ok($$
  SELECT public.accept_quotation('0380c000-0000-4000-8000-000000000002', '0380a000-0000-4000-8000-000000000001',
                                 'HSP-T038-0004', 'Noida', '[]')
$$, 'HS422', NULL, 'empty milestones raise HS422');
SELECT is((SELECT status::text FROM quotations WHERE id = '0380c000-0000-4000-8000-000000000002'), 'viewed',
  'quotation still open');

-- 5. Only service_role may call it.
SELECT ok(NOT has_function_privilege('anon', 'public.accept_quotation(uuid,uuid,text,text,jsonb)', 'EXECUTE')
          AND NOT has_function_privilege('authenticated', 'public.accept_quotation(uuid,uuid,text,text,jsonb)', 'EXECUTE'),
  'anon and authenticated cannot execute accept_quotation');
SELECT ok(has_function_privilege('service_role', 'public.accept_quotation(uuid,uuid,text,text,jsonb)', 'EXECUTE'),
  'service_role can execute accept_quotation');

SELECT * FROM finish();
ROLLBACK;
