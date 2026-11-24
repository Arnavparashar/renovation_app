-- 037: every public table has RLS on AND exactly the expected explicit grants.
-- Fails when a new table is added without `ENABLE ROW LEVEL SECURITY` and explicit grants
-- (AGENTS.md rule 9). The local stack's default privileges give anon/authenticated everything,
-- so a new table that relies on defaults fails the "exactly" checks here; on production it would
-- get no usable privileges at all.
--
-- Expected (migration 037):
--   service_role   all table privileges on every table; USAGE, SELECT, UPDATE on every sequence
--   authenticated  SELECT, INSERT, UPDATE, DELETE on every table (no TRUNCATE/REFERENCES/TRIGGER);
--                  USAGE, SELECT on every sequence
--   anon           only the (table, operation) pairs below, which RLS policies let a visitor use;
--                  nothing on sequences
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(11);

CREATE TEMP TABLE expected_anon (tbl text, op text) ON COMMIT DROP;
INSERT INTO expected_anon VALUES
  ('contractor_profiles', 'SELECT'),
  ('maintenance_plans', 'SELECT'),
  ('maintenance_services', 'SELECT'),
  ('reviews', 'SELECT'),
  ('services', 'SELECT');
GRANT SELECT ON expected_anon TO anon;

CREATE TEMP VIEW public_tables AS
  SELECT c.oid, c.relname::text AS tbl, c.relrowsecurity AS rls
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r';
CREATE TEMP VIEW public_sequences AS
  SELECT c.oid, c.relname::text AS seq
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'S';
CREATE TEMP VIEW table_ops AS
  SELECT unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS op;

-- 1. RLS everywhere.
SELECT is((SELECT string_agg(tbl, ', ' ORDER BY tbl) FROM public_tables WHERE NOT rls), NULL,
  'every public table has RLS enabled');

-- 2. service_role: everything on every table.
SELECT is((SELECT string_agg(t.tbl || ':' || o.op, ', ' ORDER BY t.tbl, o.op)
             FROM public_tables t CROSS JOIN table_ops o
            WHERE NOT has_table_privilege('service_role', t.oid, o.op)), NULL,
  'service_role has every table privilege on every public table');

-- 3. authenticated: exactly SELECT/INSERT/UPDATE/DELETE.
SELECT is((SELECT string_agg(t.tbl || ':' || o.op, ', ' ORDER BY t.tbl, o.op)
             FROM public_tables t CROSS JOIN table_ops o
            WHERE o.op IN ('SELECT','INSERT','UPDATE','DELETE')
              AND NOT has_table_privilege('authenticated', t.oid, o.op)), NULL,
  'authenticated has SELECT, INSERT, UPDATE, DELETE on every public table');
SELECT is((SELECT string_agg(t.tbl || ':' || o.op, ', ' ORDER BY t.tbl, o.op)
             FROM public_tables t CROSS JOIN table_ops o
            WHERE o.op IN ('TRUNCATE','REFERENCES','TRIGGER')
              AND has_table_privilege('authenticated', t.oid, o.op)), NULL,
  'authenticated has no TRUNCATE, REFERENCES or TRIGGER on any public table');

-- 4. anon: exactly the expected pairs.
SELECT is((SELECT string_agg(t.tbl || ':' || o.op, ', ' ORDER BY t.tbl, o.op)
             FROM public_tables t CROSS JOIN table_ops o
            WHERE has_table_privilege('anon', t.oid, o.op)
              AND NOT EXISTS (SELECT 1 FROM expected_anon e WHERE e.tbl = t.tbl AND e.op = o.op)), NULL,
  'anon has no table privilege beyond the expected list');
SELECT is((SELECT string_agg(e.tbl || ':' || e.op, ', ' ORDER BY e.tbl, e.op)
             FROM expected_anon e LEFT JOIN public_tables t ON t.tbl = e.tbl
            WHERE t.oid IS NULL OR NOT has_table_privilege('anon', t.oid, e.op)), NULL,
  'anon has every expected privilege');

-- 5. Each anon grant is backed by a policy for that operation that applies to anon.
SELECT is((SELECT string_agg(e.tbl || ':' || e.op, ', ' ORDER BY e.tbl)
             FROM expected_anon e
            WHERE NOT EXISTS (SELECT 1 FROM pg_policies p
                               WHERE p.schemaname = 'public' AND p.tablename = e.tbl
                                 AND p.cmd IN (e.op, 'ALL')
                                 AND p.roles && ARRAY['anon','public']::name[])), NULL,
  'every anon grant has a matching RLS policy');

-- 6. Sequences.
SELECT is((SELECT string_agg(s.seq, ', ' ORDER BY s.seq) FROM public_sequences s
            WHERE NOT (has_sequence_privilege('service_role', s.oid, 'USAGE')
                       AND has_sequence_privilege('service_role', s.oid, 'SELECT')
                       AND has_sequence_privilege('service_role', s.oid, 'UPDATE')
                       AND has_sequence_privilege('authenticated', s.oid, 'USAGE')
                       AND has_sequence_privilege('authenticated', s.oid, 'SELECT'))
               OR has_sequence_privilege('anon', s.oid, 'USAGE')
               OR has_sequence_privilege('anon', s.oid, 'SELECT')
               OR has_sequence_privilege('anon', s.oid, 'UPDATE')), NULL,
  'sequences: service_role and authenticated can use them, anon cannot');

-- 7. Behaviour through the roles (seed data).
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT lives_ok('SELECT count(*) FROM public.reviews', 'anon can read the public reviews table');
SELECT throws_ok('SELECT count(*) FROM public.bookings', '42501', NULL, 'anon reading bookings is denied (42501)');
RESET ROLE;

SELECT set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.bookings), 2, 'a homeowner reads their own 2 bookings through RLS');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
