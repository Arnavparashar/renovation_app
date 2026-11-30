-- 041: erasing a referral agent deletes their application, keeps their commissions without the
-- agent link, and unlinks the leads they referred (client data and consent stay). Seed: agent@
-- (f…01) referred lead …11 with a pending ₹7,500 commission.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(14);

INSERT INTO erasure_requests (id, request_number, user_id, email_at_request, name_at_request, status)
VALUES ('e1000000-0000-4000-8000-000000000001', 'ER-T041', 'f0000000-0000-4000-8000-000000000001',
        'agent@example.test', 'Arjun Agent', 'approved');

SELECT lives_ok(
  $$SELECT public.execute_erasure('e1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001')$$,
  'execute_erasure runs for an agent');

SELECT is((SELECT count(*)::int FROM agent_applications WHERE user_id = 'f0000000-0000-4000-8000-000000000001'), 0,
  'the agent application is deleted');
SELECT is((SELECT count(*)::int FROM agent_commissions WHERE renovation_request_id = '10000000-0000-4000-8000-000000000011'),
  1, 'the commission record is kept');
SELECT ok((SELECT agent_id IS NULL AND amount = 7500 AND status = 'pending' FROM agent_commissions
            WHERE renovation_request_id = '10000000-0000-4000-8000-000000000011'),
  'the commission keeps amount and status, without the agent link');
SELECT ok((SELECT referred_by_agent_id IS NULL AND client_contact_consent AND client_contact_consent_at IS NOT NULL
                  AND full_name = 'Rohit Client'
             FROM renovation_requests WHERE id = '10000000-0000-4000-8000-000000000011'),
  'the referred lead stays with the client (consent kept), unlinked from the agent');
SELECT is((SELECT full_name FROM user_profiles WHERE user_id = 'f0000000-0000-4000-8000-000000000001'),
  'Deleted User', 'the agent profile is anonymised');

SELECT is((SELECT deletion_summary->>'agent_application_deleted' FROM erasure_requests WHERE request_number = 'ER-T041'),
  'true', 'summary: application deleted');
SELECT is((SELECT (deletion_summary->>'agent_commissions_retained')::int FROM erasure_requests WHERE request_number = 'ER-T041'),
  1, 'summary: 1 commission retained (counted before unlinking)');
SELECT is((SELECT (deletion_summary->>'referred_leads_detached')::int FROM erasure_requests WHERE request_number = 'ER-T041'),
  1, 'summary: 1 referred lead detached');

-- Another agent's data is untouched.
SELECT ok((SELECT referred_by_agent_id = 'f0000000-0000-4000-8000-000000000002' FROM renovation_requests
            WHERE id = '10000000-0000-4000-8000-000000000012'),
  'agent2''s referral is untouched');

-- Still callable only by the service role.
SELECT ok(NOT has_function_privilege('authenticated', 'public.execute_erasure(uuid, uuid)', 'EXECUTE'),
  'authenticated cannot run execute_erasure');

-- A customer's erasure reports zero agent data.
INSERT INTO erasure_requests (id, request_number, user_id, email_at_request, name_at_request, status)
VALUES ('e1000000-0000-4000-8000-000000000002', 'ER-T041B', 'd0000000-0000-4000-8000-000000000002',
        'homeowner2@example.test', 'Hema Homeowner', 'approved');
SELECT is(public.execute_erasure('e1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001')
            ->> 'agent_commissions_retained', '0', 'a customer erasure reports no agent data');

-- 028 bugs fixed in 041: a customer WITH a published review (homeowner@, seed) can now be erased,
-- and the review is kept under the anonymised profile.
INSERT INTO erasure_requests (id, request_number, user_id, email_at_request, name_at_request, status)
VALUES ('e1000000-0000-4000-8000-000000000003', 'ER-T041C', 'd0000000-0000-4000-8000-000000000001',
        'homeowner@example.test', 'Harsh Homeowner', 'approved');
SELECT lives_ok(
  $$SELECT public.execute_erasure('e1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001')$$,
  'a customer with a published review can be erased (028 failed on homeowner_id = NULL / theme_saves)');
SELECT is((SELECT (deletion_summary->>'published_reviews_retained')::int FROM erasure_requests WHERE request_number = 'ER-T041C'),
  (SELECT count(*)::int FROM reviews WHERE homeowner_id = 'd0000000-0000-4000-8000-000000000001' AND published),
  'published reviews are kept and counted');

SELECT * FROM finish();
ROLLBACK;
