-- ============================================================
-- Renozo: LOCAL test data (supabase/seed.sql)
--
-- Loaded only by `npx supabase db reset` / `supabase start` on the LOCAL stack.
-- NEVER run against production: `supabase db push` does not include it unless --include-seed
-- is passed, and it must never be passed (docs/DATABASE.md §11).
--
-- Services (migration 006) and maintenance services/plans (014) already come from migrations.
--
-- Test accounts (all @example.test, local only). Password for every account: LocalTest-2026!
--   admin@example.test       admin (must enrol TOTP at /admin/mfa/setup before admin data shows)
--   contractor@example.test  contractor (Renozo's own contractor, verified)
--   homeowner@example.test   homeowner with a lead → quote → project assigned to the contractor
--   homeowner2@example.test  homeowner with no booking assigned to the contractor
--   homeowner3@example.test  homeowner whose instant job is assigned to the contractor (not started; mobile phase 2)
--   agent@example.test       approved referral agent: one referred client, a pending commission
--   agent2@example.test      approved referral agent: one referred client, no commission
--   applicant@example.test   homeowner whose agent application is pending
--   contractor@ also has an assigned (not started) instant job and a scheduled maintenance visit.
-- ============================================================

-- ── Auth users ──────────────────────────────────────────────────────────────
-- handle_new_user() creates a 'homeowner' profile for each; roles are raised below.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
SELECT
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('LocalTest-2026!', extensions.gen_salt('bf')), NOW(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name, 'phone', u.phone),
  NOW(), NOW(), '', '', '', '', '', '', '', ''
FROM (VALUES
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@example.test',      'Asha Admin',       '9000000001'),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'contractor@example.test', 'Chetan Contractor', '9000000002'),
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'homeowner@example.test',  'Harsh Homeowner',  '9000000003'),
  ('d0000000-0000-4000-8000-000000000002'::uuid, 'homeowner2@example.test', 'Hema Homeowner',   '9000000004'),
  ('d0000000-0000-4000-8000-000000000003'::uuid, 'homeowner3@example.test', 'Hari Homeowner',   '9000000008'),
  ('f0000000-0000-4000-8000-000000000001'::uuid, 'agent@example.test',      'Arjun Agent',      '9000000005'),
  ('f0000000-0000-4000-8000-000000000002'::uuid, 'agent2@example.test',     'Anita Agent',      '9000000006'),
  ('f0000000-0000-4000-8000-000000000003'::uuid, 'applicant@example.test',  'Aman Applicant',   '9000000007')
) AS u(id, email, full_name, phone);

INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
SELECT gen_random_uuid(), id, id::text,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', NOW(), NOW(), NOW()
FROM auth.users WHERE email LIKE '%@example.test';

-- Roles (allowed here: the seed runs as postgres, a service context for guard_user_profiles).
UPDATE public.user_profiles SET role = 'admin', city = 'Delhi'
  WHERE user_id = 'a0000000-0000-4000-8000-000000000001';
UPDATE public.user_profiles SET role = 'contractor', city = 'Noida'
  WHERE user_id = 'c0000000-0000-4000-8000-000000000001';
UPDATE public.user_profiles SET city = 'Noida'
  WHERE user_id IN ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');

INSERT INTO public.contractor_profiles (user_id, contractor_type, specializations, experience_years, bio, is_verified, city)
VALUES ('c0000000-0000-4000-8000-000000000001', 'employed', '{Carpentry,Plumbing,"Modular Kitchen"}', 12,
        'Site lead for Renozo projects in Noida.', true, 'Noida');

-- ── Leads ───────────────────────────────────────────────────────────────────
INSERT INTO public.renovation_requests (id, city, locality, property_type, scope, budget_range, timeline_preference,
  full_name, mobile, email, user_id, status, carpet_area_sqft, size_input_mode, notes)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Noida', 'Sector 50', '3BHK', '{kitchen,bathroom}', '5_10L', 'within_1_month',
   'Harsh Homeowner', '9000000003', 'homeowner@example.test', 'd0000000-0000-4000-8000-000000000001', 'won', 1450, 'total_area',
   'Kitchen and two bathrooms.'),
  ('10000000-0000-4000-8000-000000000002', 'Gurugram', 'DLF Phase 2', '2BHK', '{painting}', 'under_5L', 'just_exploring',
   'Anonymous Visitor', '9000000009', NULL, NULL, 'new', NULL, NULL, 'Saved from the cost estimator (Standard finish).'),
  ('10000000-0000-4000-8000-000000000003', 'Delhi', 'Saket', '2BHK', '{full_home}', '10_20L', '1_3_months',
   'Hema Homeowner', '9000000004', 'homeowner2@example.test', 'd0000000-0000-4000-8000-000000000002', 'contacted', 980, 'total_area',
   NULL);

INSERT INTO public.site_visits (id, request_id, scheduled_date, scheduled_time, address, assigned_to, status,
  measured_area_sqft, site_notes, completed_at)
VALUES ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', CURRENT_DATE - 20, '11:00',
        'Tower B, Sector 50, Noida', 'c0000000-0000-4000-8000-000000000001', 'completed', 1440,
        'Kitchen 120 sq ft, two bathrooms 45 sq ft each.', NOW() - INTERVAL '20 days');

-- ── Quotation (accepted, 30/40/30) ──────────────────────────────────────────
-- Lines: 300000 + 2 × 120000 = 540000; GST 18% = 97200; total 637200; stages 191160 / 254880 / 191160.
INSERT INTO public.quotations (id, request_id, site_visit_id, customer_name, customer_mobile, customer_email,
  project_address, project_title, project_scope, line_items, subtotal, gst_rate, gst_amount, discount_amount,
  total_amount, payment_schedule, status, validity_days, sent_at, viewed_at, accepted_at, created_by, project_area_sqft)
VALUES ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'Harsh Homeowner', '9000000003', 'homeowner@example.test', 'Tower B, Sector 50, Noida',
  'Kitchen and bathrooms renovation', 'Modular kitchen rebuild and two bathroom renovations',
  '[{"category":"Kitchen","description":"Modular kitchen, BWP ply, quartz top","qty":1,"unit":"lot","rate":300000,"amount":300000},
    {"category":"Bathroom","description":"Bathroom renovation incl. waterproofing","qty":2,"unit":"nos","rate":120000,"amount":240000}]',
  540000, 18, 97200, 0, 637200,
  '[{"milestone":"Advance Payment","percentage":30,"description":"On acceptance of quotation","amount":191160},
    {"milestone":"Work in Progress","percentage":40,"description":"Mid-project milestone","amount":254880},
    {"milestone":"Completion & Handover","percentage":30,"description":"On project completion","amount":191160}]',
  'accepted', 15, NOW() - INTERVAL '15 days', NOW() - INTERVAL '14 days', NOW() - INTERVAL '12 days',
  'a0000000-0000-4000-8000-000000000001', 1440);

-- ── Bookings ────────────────────────────────────────────────────────────────
-- B1: the project (quotation bookings get no automatic milestones; they're inserted below).
-- B2: a completed instant job for the same homeowner, done by the contractor.
-- B3: a completed instant job for homeowner2 with NO contractor assigned.
INSERT INTO public.bookings (id, homeowner_id, contractor_id, service_category, booking_type, status, description,
  address, city, scheduled_date, scheduled_time, total_amount, paid_amount, request_id, quotation_id, project_title,
  area_sqft, completed_at)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'Kitchen Remodeling', 'project', 'in_progress', 'Modular kitchen rebuild and two bathroom renovations',
   'Tower B, Sector 50, Noida', 'Noida', CURRENT_DATE - 10, '10:00', 637200, 191160,
   '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Kitchen and bathrooms renovation', 1440, NULL),
  ('40000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'Plumbing', 'instant', 'completed', 'Fix leaking kitchen tap and replace angle valves',
   'Tower B, Sector 50, Noida', 'Noida', CURRENT_DATE - 40, '15:00', 1800, 1800, NULL, NULL, NULL, NULL, NOW() - INTERVAL '40 days'),
  ('40000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000002', NULL,
   'Painting', 'instant', 'completed', 'Touch-up painting in the living room',
   'Saket, New Delhi', 'Delhi', CURRENT_DATE - 30, '09:30', 6500, 6500, NULL, NULL, NULL, NULL, NOW() - INTERVAL '30 days');

INSERT INTO public.milestones (id, booking_id, milestone_number, title, description, percentage, amount, status)
VALUES
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 1, 'Advance Payment', 'On acceptance of quotation', 30, 191160, 'approved'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 2, 'Work in Progress', 'Mid-project milestone', 40, 254880, 'in_progress'),
  ('50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000001', 3, 'Completion & Handover', 'On project completion', 30, 191160, 'pending');

INSERT INTO public.payments (booking_id, milestone_id, razorpay_order_id, razorpay_payment_id, amount, status, payment_type)
VALUES ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'order_seed_0001', 'pay_seed_0001',
        191160, 'captured', 'milestone_1');

INSERT INTO public.project_updates (booking_id, category, title, description, created_by, is_public)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'progress', 'Demolition done', 'Old kitchen and bathroom tiles removed; plumbing lines exposed.',
   'a0000000-0000-4000-8000-000000000001', true),
  ('40000000-0000-4000-8000-000000000001', 'general', 'Internal: vendor delay', 'Quartz slab delivery moved by 3 days.',
   'a0000000-0000-4000-8000-000000000001', false);

INSERT INTO public.project_messages (booking_id, sender, sender_id, body)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'homeowner', 'd0000000-0000-4000-8000-000000000001', 'Can we see the tile samples this week?'),
  ('40000000-0000-4000-8000-000000000001', 'homeserve', 'a0000000-0000-4000-8000-000000000001', 'Yes, we will bring them on Thursday.');

-- ── Reviews: one published, one waiting for approval ────────────────────────
INSERT INTO public.reviews (booking_id, homeowner_id, contractor_id, rating, comment, subject_type, published)
VALUES
  ('40000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   5, 'Quick and tidy work, fixed the leak in an hour.', 'project', true),
  ('40000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000002', NULL,
   3, 'Good finish but arrived late.', 'project', false);

-- ── Maintenance: a property and an active membership ────────────────────────
-- Plans stay inactive in production until priced (PRD Q8). LOCAL ONLY: activate 'essential' with a placeholder price.
UPDATE public.maintenance_plans SET is_active = true, annual_price = 4999 WHERE code = 'essential';

INSERT INTO public.customer_properties (id, user_id, label, address_line, city, booking_id)
VALUES ('60000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Home', 'Tower B, Sector 50', 'Noida',
        '40000000-0000-4000-8000-000000000001');

INSERT INTO public.maintenance_subscriptions (user_id, plan_id, property_id, status, plan_snapshot, price_paid, start_date, end_date)
SELECT 'd0000000-0000-4000-8000-000000000001', p.id, '60000000-0000-4000-8000-000000000001', 'active', to_jsonb(p), 4999,
       CURRENT_DATE - 30, CURRENT_DATE + 335
FROM public.maintenance_plans p WHERE p.code = 'essential';

-- ── Support ─────────────────────────────────────────────────────────────────
INSERT INTO public.support_tickets (id, user_id, name, email, subject, category)
VALUES ('70000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Harsh Homeowner',
        'homeowner@example.test', 'Invoice for the advance payment', 'billing');

INSERT INTO public.support_ticket_messages (ticket_id, sender_role, body)
VALUES ('70000000-0000-4000-8000-000000000001', 'customer', 'Please send a GST invoice for the advance payment.');

-- ── Referral agents (migration 040) ─────────────────────────────────────────
INSERT INTO public.agent_applications (user_id, full_name, phone, city, occupation, status, reviewed_by, reviewed_at)
VALUES
  ('f0000000-0000-4000-8000-000000000001', 'Arjun Agent', '9000000005', 'Noida', 'Property broker', 'approved',
   'a0000000-0000-4000-8000-000000000001', NOW() - INTERVAL '30 days'),
  ('f0000000-0000-4000-8000-000000000002', 'Anita Agent', '9000000006', 'Gurugram', 'RWA member', 'approved',
   'a0000000-0000-4000-8000-000000000001', NOW() - INTERVAL '25 days'),
  ('f0000000-0000-4000-8000-000000000003', 'Aman Applicant', '9000000007', 'Delhi', 'Interior designer', 'pending',
   NULL, NULL);
UPDATE public.user_profiles SET role = 'agent'
  WHERE user_id IN ('f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002');

INSERT INTO public.renovation_requests (id, city, locality, property_type, scope, full_name, mobile, status,
  referred_by_agent_id, client_contact_consent, client_contact_consent_at, notes)
VALUES
  ('10000000-0000-4000-8000-000000000011', 'Noida', 'Sector 62', '3BHK', '{full_home}', 'Rohit Client', '9000000011',
   'qualified', 'f0000000-0000-4000-8000-000000000001', TRUE, NOW() - INTERVAL '10 days', 'Referred by Arjun.'),
  ('10000000-0000-4000-8000-000000000012', 'Gurugram', 'Sector 56', '2BHK', '{kitchen}', 'Sunita Client', '9000000012',
   'new', 'f0000000-0000-4000-8000-000000000002', TRUE, NOW() - INTERVAL '2 days', NULL);

INSERT INTO public.agent_commissions (agent_id, renovation_request_id, commission_type, amount, status, created_by)
VALUES ('f0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 'fixed', 7500, 'pending',
        'a0000000-0000-4000-8000-000000000001');

-- ── Contractor fixtures for the mobile app (phase 2) ───────────────────────────
-- An instant job assigned to the contractor (not started yet) and a maintenance visit assigned to them.
INSERT INTO public.bookings (id, homeowner_id, contractor_id, service_category, booking_type, status, description,
  address, city, scheduled_date, scheduled_time, total_amount, paid_amount)
VALUES ('40000000-0000-4000-8000-000000000009', 'd0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001',
        'Plumbing', 'instant', 'assigned', 'Replace kitchen sink mixer', 'C-12, Saket', 'Delhi', CURRENT_DATE + 2, '10:00',
        1500, 0);

INSERT INTO public.maintenance_requests (id, user_id, service_id, category, property_id, address_snapshot, city, description)
SELECT '80000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', s.id, s.category,
       '60000000-0000-4000-8000-000000000001', 'Tower B, Sector 50', 'Noida', 'Bathroom tap leaking under the basin.'
FROM public.maintenance_services s WHERE s.slug = 'plumbing-visit';

INSERT INTO public.maintenance_visits (id, request_id, scheduled_date, time_window, status, technician_id, notes)
VALUES ('90000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', CURRENT_DATE + 1, 'morning',
        'scheduled', 'c0000000-0000-4000-8000-000000000001', 'Bring a basin wrench.');
