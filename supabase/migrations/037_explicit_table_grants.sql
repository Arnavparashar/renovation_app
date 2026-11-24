-- ============================================================
-- HomeServe — Explicit table and sequence privileges for the API roles
-- Migration: 037_explicit_table_grants.sql
--
-- Problem (found 2026-11-23, right after the first production push): the production project
-- does not give new tables to the API roles automatically. Its default privileges for tables
-- created by `postgres` in `public` grant anon / authenticated / service_role only
-- TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, and nothing on sequences. So every API request failed
-- with "permission denied for table …" (42501), even with the service-role key. The local stack
-- grants everything by default, which hid this; migrations 001–036 never granted explicitly.
--
-- Fix (owner decision 2026-11-23): grant explicitly, per role. RLS (on for every table) still
-- decides which ROWS each role sees or changes; these grants only decide which OPERATIONS reach RLS.
--   • service_role  full privileges on every table and sequence (server-side client).
--   • authenticated SELECT, INSERT, UPDATE, DELETE on every table; USAGE, SELECT on every sequence.
--                   Not TRUNCATE (it ignores RLS), REFERENCES or TRIGGER: the app never needs them.
--   • anon          ONLY the operations an RLS policy lets a visitor use. Derived from pg_policies:
--                   a policy counts when it applies to anon/public and one of its OR-branches needs no
--                   signed-in user (no auth.uid(), is_admin() or booking/technician helper). Result:
--                   SELECT on contractor_profiles (is_verified), maintenance_plans (is_active),
--                   maintenance_services (is_active), reviews (published), services (is_active).
--                   No INSERT anywhere: the lead form posts to an API route that uses the service role.
--
-- No default privileges are set (owner decision): every new table must enable RLS and grant
-- explicitly in its own migration (AGENTS.md rule 9; test 037_table_grants enforces it).
-- REVOKE first so the result is the same whatever the starting defaults are (local or hosted).
-- Functions are unchanged: their EXECUTE grants are already explicit in earlier migrations.
-- ============================================================

-- Tables
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON
  public.contractor_profiles,
  public.maintenance_plans,
  public.maintenance_services,
  public.reviews,
  public.services
TO anon;

-- Sequences (number generators used by insert triggers)
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
