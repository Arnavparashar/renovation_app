-- ============================================================
-- HomeServe — Contractor contact details only for people who need them
-- Migration: 035_contractor_profile_visibility.sql
--
-- Problem: "user_profiles: select" (005) let ANY signed-in user read every contractor's
-- profile row (name, phone, email, city), e.g. a homeowner who never booked anything.
--
-- New rule (owner decision 2026-11-23). A contractor's user_profiles row is readable only by:
--   • the contractor themselves
--   • admins (private.is_admin(): role admin + aal2, migration 032)
--   • homeowners with a booking assigned to that contractor (bookings.contractor_id)
-- Every other profile keeps the old rule (own row or admin).
--
-- The booking check runs in a SECURITY DEFINER helper so the policy doesn't depend on the
-- bookings policies (same pattern as private.is_assigned_technician, migration 024).
--
-- Scope: drops and re-creates ONE policy ("user_profiles: select"); adds one helper function.
-- No other policy, table or row changes. Server code that uses the service role is unaffected
-- (it bypasses RLS and does its own ownership checks).
-- ============================================================

CREATE OR REPLACE FUNCTION private.has_booking_with_contractor(p_contractor_id UUID)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.contractor_id = p_contractor_id
      AND b.homeowner_id = (SELECT auth.uid())
  )
$$;

-- anon needs EXECUTE too: the policy is evaluated for anonymous reads of user_profiles, and a
-- missing grant would turn "no rows" into a permission error. For anon, auth.uid() is NULL,
-- so the function returns false.
REVOKE ALL ON FUNCTION private.has_booking_with_contractor(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_booking_with_contractor(UUID) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "user_profiles: select" ON public.user_profiles;
CREATE POLICY "user_profiles: select" ON public.user_profiles FOR SELECT
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_admin())
    OR (role = 'contractor' AND private.has_booking_with_contractor(user_id))
  );
