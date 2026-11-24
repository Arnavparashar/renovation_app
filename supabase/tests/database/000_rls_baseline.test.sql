-- Baseline security checks for every table in `public` (runs on the LOCAL stack only):
--   npx supabase test db supabase/tests/database
-- 1. RLS is enabled on every table.
-- 2. No table is writable by the public: as `anon`, an INSERT is rejected (42501) and an UPDATE
--    or DELETE touches no rows (or is rejected), on every table, with the seed data present.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(4);

SELECT is(
  (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity),
  0,
  'RLS is enabled on every public table'
);

SELECT ok(
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r') >= 32,
  'at least the 32 known tables exist'
);

CREATE TEMP TABLE anon_write_results (tbl text, op text, outcome text) ON COMMIT DROP;
GRANT ALL ON anon_write_results TO anon;

SET LOCAL ROLE anon;
DO $$
DECLARE
  t   text;
  col text;
  n   bigint;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
           WHERE ns.nspname = 'public' AND c.relkind = 'r' ORDER BY 1 LOOP
    -- INSERT must be rejected outright.
    BEGIN
      EXECUTE format('INSERT INTO public.%I DEFAULT VALUES', t);
      INSERT INTO anon_write_results VALUES (t, 'insert', 'ALLOWED');
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO anon_write_results VALUES (t, 'insert', SQLSTATE);
    END;

    SELECT a.attname INTO col FROM pg_attribute a
      WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY a.attnum LIMIT 1;

    -- UPDATE / DELETE must not touch any row.
    BEGIN
      EXECUTE format('UPDATE public.%I SET %I = %I', t, col, col);
      GET DIAGNOSTICS n = ROW_COUNT;
      INSERT INTO anon_write_results VALUES (t, 'update', CASE WHEN n = 0 THEN '0 rows' ELSE 'ALLOWED' END);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO anon_write_results VALUES (t, 'update', SQLSTATE);
    END;
    BEGIN
      EXECUTE format('DELETE FROM public.%I', t);
      GET DIAGNOSTICS n = ROW_COUNT;
      INSERT INTO anon_write_results VALUES (t, 'delete', CASE WHEN n = 0 THEN '0 rows' ELSE 'ALLOWED' END);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO anon_write_results VALUES (t, 'delete', SQLSTATE);
    END;
  END LOOP;
END
$$;
RESET ROLE;

SELECT is(
  (SELECT string_agg(tbl || ':' || outcome, ', ' ORDER BY tbl) FROM anon_write_results
    WHERE op = 'insert' AND outcome <> '42501'),
  NULL,
  'anon cannot INSERT into any public table (every attempt fails with 42501)'
);

SELECT is(
  (SELECT string_agg(tbl || ':' || op || ':' || outcome, ', ' ORDER BY tbl, op) FROM anon_write_results
    WHERE op IN ('update', 'delete') AND outcome NOT IN ('0 rows', '42501')),
  NULL,
  'anon cannot UPDATE or DELETE any row in any public table'
);

SELECT * FROM finish();
ROLLBACK;
