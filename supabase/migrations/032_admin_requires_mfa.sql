-- ============================================================
-- HomeServe — Admin database access requires an MFA-verified session
-- Migration: 032_admin_requires_mfa.sql
--
-- Security audit finding S-01 (docs/SECURITY-AUDIT.md, BUILD-PLAN T2.8):
-- private.is_admin() (005_security_hardening.sql) checked only the role. Every admin RLS policy
-- uses it, so an admin who had entered only their password (session at aal1, no TOTP yet) could
-- call Supabase directly with the public anon key and get full admin access, bypassing the app's
-- MFA gate.
--
-- Change: is_admin() is now true only when the role is 'admin' AND the session's JWT carries
-- aal = 'aal2' (Supabase sets this claim after a successful TOTP verification).
--
-- Scope:
--   • Replaces ONLY private.is_admin(). Same signature, language, volatility and safety settings,
--     so every policy and private.is_privileged() pick it up without being recreated.
--   • No table, policy or data is changed: no UPDATE / DELETE / ALTER TABLE / DROP here.
--   • The service role and dashboard sessions are unaffected (they bypass RLS / are covered by
--     private.is_service_context()).
--   • Admins must complete TOTP before admin data is visible. The app already enforces this for
--     every /admin page (src/middleware.ts) and admin API (requireAdminApi / isMfaAdmin).
-- ============================================================

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    private.current_user_role() = 'admin'
      AND (SELECT auth.jwt() ->> 'aal') = 'aal2',
    false
  )
$$;

-- Re-state the grants from 005 (CREATE OR REPLACE keeps them; stated for clarity). RLS policies run
-- as the calling role, so anon and authenticated must be able to execute it.
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO anon, authenticated, service_role;
