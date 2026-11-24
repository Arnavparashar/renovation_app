-- 033: renovation_requests.estimate_quality (nullable, four tiers only).
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(5);

SELECT has_column('public', 'renovation_requests', 'estimate_quality', 'estimate_quality exists');
SELECT col_is_null('public', 'renovation_requests', 'estimate_quality', 'estimate_quality is nullable');

SELECT lives_ok(
  $$INSERT INTO renovation_requests (city, locality, property_type, full_name, mobile, estimate_quality)
    VALUES ('Noida', 'Sector 62', '2BHK', 'Test Lead', '9000000010', 'Premium')$$,
  'a known tier is accepted'
);
SELECT lives_ok(
  $$INSERT INTO renovation_requests (city, locality, property_type, full_name, mobile)
    VALUES ('Noida', 'Sector 62', '2BHK', 'Test Lead', '9000000011')$$,
  'no tier (NULL) is accepted'
);
SELECT throws_ok(
  $$INSERT INTO renovation_requests (city, locality, property_type, full_name, mobile, estimate_quality)
    VALUES ('Noida', 'Sector 62', '2BHK', 'Test Lead', '9000000012', 'Gold')$$,
  '23514', NULL,
  'an unknown tier is rejected by the CHECK'
);

SELECT * FROM finish();
ROLLBACK;
