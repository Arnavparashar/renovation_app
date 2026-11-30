-- ============================================================
-- Renozo — Referral agents: applications, referred leads, commissions
-- Migration: 040_agent_referrals.sql
--
-- An agent is a referral partner who brings in flat-owner clients (specs/MOBILE-PRD.md).
--   * New role 'agent'. Nobody can give it to themselves: guard_user_profiles (018) already
--     rejects any role change from a client session; only review_agent_application() (admin,
--     aal2) or a service context sets it.
--   * agent_applications: a signed-in homeowner applies; status pending → approved / rejected.
--   * renovation_requests.referred_by_agent_id + a REQUIRED client-consent flag and timestamp
--     for every lead an agent submits.
--   * agent_commissions: fixed amount per referred lead, set by an admin per deal.
--     commission_type is stored ('fixed' only for now) so a percentage can be added later.
--
-- Access (RLS + explicit grants, AGENTS.md rule 9):
--   * agent_applications: the applicant reads and creates only their own row; admins all.
--   * agent_commissions:  the agent reads only their own rows; only admins write.
--   * Referred leads: agents get NO policy on renovation_requests. RLS is per row and cannot hide
--     columns (admin_notes, estimates, assignment), so agents create and read their leads only
--     through submit_agent_referral() / get_agent_referrals(), which expose a minimal set of
--     fields and only the caller's own referrals.
--   * Customers and contractors get nothing on the new tables.
--
-- The enum value 'agent' is added in this transaction, so nothing below casts the literal
-- 'agent' to user_role at creation time (Postgres forbids using a new enum value before COMMIT):
-- SQL bodies compare role::text, plpgsql bodies are only parsed when they run.
-- ============================================================

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'agent';

-- ── Helper ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION private.is_agent()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT p.role::text = 'agent' FROM public.user_profiles p WHERE p.user_id = (SELECT auth.uid())),
    false
  )
$$;
REVOKE ALL ON FUNCTION private.is_agent() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_agent() TO anon, authenticated, service_role;

-- ── Agent applications ──────────────────────────────────────────────────────
CREATE TYPE public.agent_application_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE public.agent_applications (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name        TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  phone            TEXT NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  city             TEXT CHECK (city IS NULL OR char_length(city) <= 80),
  occupation       TEXT CHECK (occupation IS NULL OR char_length(occupation) <= 120),
  message          TEXT CHECK (message IS NULL OR char_length(message) <= 2000),
  status           public.agent_application_status NOT NULL DEFAULT 'pending',
  rejection_reason TEXT,
  reviewed_by      UUID REFERENCES auth.users(id),
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_agent_applications_status ON public.agent_applications(status);
CREATE TRIGGER agent_applications_updated_at BEFORE UPDATE ON public.agent_applications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.agent_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent_applications: select own or admin" ON public.agent_applications FOR SELECT
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_admin()));
-- Only a homeowner may apply, only for themselves, and only as a fresh pending application.
CREATE POLICY "agent_applications: insert own" ON public.agent_applications FOR INSERT
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT private.current_user_role()) = 'homeowner'
    AND status = 'pending'
    AND reviewed_by IS NULL AND reviewed_at IS NULL AND rejection_reason IS NULL
  );
CREATE POLICY "agent_applications: admin update" ON public.agent_applications FOR UPDATE
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "agent_applications: admin delete" ON public.agent_applications FOR DELETE
  USING ((SELECT private.is_admin()));

REVOKE ALL ON public.agent_applications FROM anon, authenticated;
GRANT ALL ON public.agent_applications TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_applications TO authenticated;

-- Admin decision: approve (role becomes 'agent') or reject, in one transaction.
CREATE OR REPLACE FUNCTION public.review_agent_application(
  p_application_id UUID,
  p_approve BOOLEAN,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.agent_application_status
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_app public.agent_applications%ROWTYPE;
  v_role TEXT;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'review_agent_application: admin only' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_app FROM public.agent_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'review_agent_application: application not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_app.status <> 'pending' THEN
    RAISE EXCEPTION 'review_agent_application: application is already %', v_app.status USING ERRCODE = 'HS409';
  END IF;

  IF p_approve THEN
    SELECT role::text INTO v_role FROM public.user_profiles WHERE user_id = v_app.user_id FOR UPDATE;
    IF v_role IS DISTINCT FROM 'homeowner' THEN
      -- Never turn an admin or contractor into an agent by accident.
      RAISE EXCEPTION 'review_agent_application: applicant role is %, expected homeowner', v_role
        USING ERRCODE = 'HS409';
    END IF;
    UPDATE public.user_profiles SET role = 'agent'::public.user_role WHERE user_id = v_app.user_id;
    UPDATE public.agent_applications
       SET status = 'approved', reviewed_by = auth.uid(), reviewed_at = NOW(), rejection_reason = NULL
     WHERE id = p_application_id;
    RETURN 'approved';
  END IF;

  UPDATE public.agent_applications
     SET status = 'rejected', reviewed_by = auth.uid(), reviewed_at = NOW(),
         rejection_reason = NULLIF(btrim(p_rejection_reason), '')
   WHERE id = p_application_id;
  RETURN 'rejected';
END;
$$;
REVOKE ALL ON FUNCTION public.review_agent_application(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_agent_application(UUID, BOOLEAN, TEXT) TO authenticated, service_role;

-- ── Referred leads ──────────────────────────────────────────────────────────
ALTER TABLE public.renovation_requests
  ADD COLUMN referred_by_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN client_contact_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN client_contact_consent_at TIMESTAMPTZ,
  ADD CONSTRAINT renovation_requests_agent_consent CHECK (
    referred_by_agent_id IS NULL
    OR (client_contact_consent AND client_contact_consent_at IS NOT NULL)
  );
CREATE INDEX idx_renovation_requests_referred_by_agent
  ON public.renovation_requests(referred_by_agent_id) WHERE referred_by_agent_id IS NOT NULL;

-- An approved agent submits a client. The client must have agreed to be contacted.
CREATE OR REPLACE FUNCTION public.submit_agent_referral(
  p_full_name TEXT,
  p_mobile TEXT,
  p_city public.ncr_city,
  p_locality TEXT,
  p_property_type public.property_type,
  p_scope public.renovation_scope[],
  p_notes TEXT,
  p_client_consent BOOLEAN
)
RETURNS TABLE (id UUID, request_number TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.is_agent() THEN
    RAISE EXCEPTION 'submit_agent_referral: approved agents only' USING ERRCODE = '42501';
  END IF;
  IF p_client_consent IS NOT TRUE THEN
    RAISE EXCEPTION 'submit_agent_referral: the client must agree to be contacted' USING ERRCODE = 'HS422';
  END IF;
  IF char_length(btrim(coalesce(p_full_name, ''))) NOT BETWEEN 1 AND 120
     OR coalesce(p_mobile, '') !~ '^[6-9][0-9]{9}$'
     OR char_length(btrim(coalesce(p_locality, ''))) NOT BETWEEN 1 AND 120
     OR char_length(coalesce(p_notes, '')) > 2000 THEN
    RAISE EXCEPTION 'submit_agent_referral: invalid client details' USING ERRCODE = 'HS422';
  END IF;
  -- Simple abuse brake: at most 20 referrals per agent per 24 hours.
  IF (SELECT count(*) FROM public.renovation_requests r
       WHERE r.referred_by_agent_id = v_uid AND r.created_at > NOW() - INTERVAL '24 hours') >= 20 THEN
    RAISE EXCEPTION 'submit_agent_referral: daily referral limit reached' USING ERRCODE = 'HS429';
  END IF;

  RETURN QUERY
  INSERT INTO public.renovation_requests AS r
    (city, locality, property_type, scope, full_name, mobile, notes, status,
     referred_by_agent_id, client_contact_consent, client_contact_consent_at)
  VALUES
    (p_city, btrim(p_locality), p_property_type, coalesce(p_scope, '{}'), btrim(p_full_name), p_mobile,
     NULLIF(btrim(coalesce(p_notes, '')), ''), 'new', v_uid, TRUE, NOW())
  RETURNING r.id, r.request_number;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_agent_referral(TEXT, TEXT, public.ncr_city, TEXT, public.property_type,
  public.renovation_scope[], TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_agent_referral(TEXT, TEXT, public.ncr_city, TEXT, public.property_type,
  public.renovation_scope[], TEXT, BOOLEAN) TO authenticated, service_role;

-- ── Commissions ─────────────────────────────────────────────────────────────
CREATE TYPE public.agent_commission_status AS ENUM ('pending', 'approved', 'paid', 'cancelled');

CREATE TABLE public.agent_commissions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Nullable only so the erasure workflow (028) can delete an agent's login while the
  -- money record stays; every new row must name the agent (trigger below).
  agent_id              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  renovation_request_id UUID NOT NULL UNIQUE REFERENCES public.renovation_requests(id) ON DELETE RESTRICT,
  commission_type       TEXT NOT NULL DEFAULT 'fixed' CHECK (commission_type IN ('fixed')),
  amount                NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  status                public.agent_commission_status NOT NULL DEFAULT 'pending',
  admin_notes           TEXT,
  created_by            UUID REFERENCES auth.users(id),
  approved_at           TIMESTAMPTZ,
  paid_at               TIMESTAMPTZ,
  cancelled_at          TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_agent_commissions_agent ON public.agent_commissions(agent_id);
CREATE INDEX idx_agent_commissions_status ON public.agent_commissions(status);
CREATE TRIGGER agent_commissions_updated_at BEFORE UPDATE ON public.agent_commissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- The commission's agent must be the agent who referred the lead.
CREATE OR REPLACE FUNCTION private.check_agent_commission()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.agent_id IS NULL THEN
    RETURN NEW;  -- agent account erased (ON DELETE SET NULL); the record is kept
  END IF;
  IF NEW.agent_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.renovation_requests r
        WHERE r.id = NEW.renovation_request_id AND r.referred_by_agent_id = NEW.agent_id) THEN
    RAISE EXCEPTION 'agent_commissions: agent % did not refer this lead', NEW.agent_id USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER agent_commissions_check BEFORE INSERT OR UPDATE OF agent_id, renovation_request_id
  ON public.agent_commissions FOR EACH ROW EXECUTE FUNCTION private.check_agent_commission();
REVOKE ALL ON FUNCTION private.check_agent_commission() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.agent_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent_commissions: select own or admin" ON public.agent_commissions FOR SELECT
  USING ((agent_id = (SELECT auth.uid()) AND (SELECT private.is_agent())) OR (SELECT private.is_admin()));
CREATE POLICY "agent_commissions: admin insert" ON public.agent_commissions FOR INSERT
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "agent_commissions: admin update" ON public.agent_commissions FOR UPDATE
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "agent_commissions: admin delete" ON public.agent_commissions FOR DELETE
  USING ((SELECT private.is_admin()));

REVOKE ALL ON public.agent_commissions FROM anon, authenticated;
GRANT ALL ON public.agent_commissions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_commissions TO authenticated;

-- ── Agent's view of their referrals (minimal fields) ────────────────────────
CREATE OR REPLACE FUNCTION public.get_agent_referrals()
RETURNS TABLE (
  id UUID,
  request_number TEXT,
  client_name TEXT,
  city public.ncr_city,
  locality TEXT,
  property_type public.property_type,
  lead_status public.lead_status,
  submitted_at TIMESTAMPTZ,
  commission_amount NUMERIC,
  commission_status public.agent_commission_status
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT r.id, r.request_number, r.full_name, r.city, r.locality, r.property_type, r.status, r.created_at,
         c.amount, c.status
    FROM public.renovation_requests r
    LEFT JOIN public.agent_commissions c
      ON c.renovation_request_id = r.id AND c.agent_id = r.referred_by_agent_id
   WHERE r.referred_by_agent_id = (SELECT auth.uid())
     AND (SELECT private.is_agent())
   ORDER BY r.created_at DESC
$$;
REVOKE ALL ON FUNCTION public.get_agent_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_agent_referrals() TO authenticated, service_role;
