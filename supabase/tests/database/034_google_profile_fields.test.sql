-- 034: handle_new_user() copies Google name/photo; the role is always 'homeowner'.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(7);

INSERT INTO auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  -- Google: `name` + `picture`, and an attempt to self-assign admin.
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'g1@example.test', '{"provider":"google"}', '{"name":"Gita Google","picture":"https://example.test/g1.png","role":"admin"}',
   NOW(), NOW()),
  -- Google: both `full_name` and `name`, plus `avatar_url`.
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'g2@example.test', '{"provider":"google"}', '{"full_name":"Gaurav Full","name":"Gaurav","avatar_url":"https://example.test/g2.png","picture":"https://example.test/other.png"}',
   NOW(), NOW()),
  -- Email sign-up with no name at all.
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'plain@example.test', '{"provider":"email"}', '{}', NOW(), NOW());

SELECT is((SELECT full_name FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000001'),
  'Gita Google', 'name is used when full_name is missing');
SELECT is((SELECT avatar_url FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000001'),
  'https://example.test/g1.png', 'picture is used when avatar_url is missing');
SELECT is((SELECT role::text FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000001'),
  'homeowner', 'a role in the metadata is ignored: always homeowner');
SELECT is((SELECT full_name FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000002'),
  'Gaurav Full', 'full_name wins over name');
SELECT is((SELECT avatar_url FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000002'),
  'https://example.test/g2.png', 'avatar_url wins over picture');
SELECT is((SELECT full_name FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000003'),
  'plain@example.test', 'falls back to the email when no name is given');
SELECT is((SELECT avatar_url FROM user_profiles WHERE user_id = 'e0000000-0000-4000-8000-000000000003'),
  NULL, 'no photo stays NULL');

SELECT * FROM finish();
ROLLBACK;
