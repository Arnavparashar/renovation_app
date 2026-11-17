-- ============================================================
-- HomeServe — Standard payment split 30 / 40 / 30 for new project bookings
-- Migration: 031_default_payment_split_30_40_30.sql
--
-- Owner decision (PRD Q13, 2026-11-17): the standard split is 30 / 40 / 30.
-- This replaces ONLY the trigger function public.create_project_milestones() (last defined in
-- 005_security_hardening.sql with 20 / 40 / 40). The existing trigger auto_create_milestones
-- (001) keeps calling it, so no trigger change is needed.
--
-- Mirrors DEFAULT_PAYMENT_SPLIT in src/lib/payments/split.ts (names, descriptions, percentages);
-- supabase/tests/031_default_payment_split.test.ts checks they stay in sync.
--
-- Scope:
--   • Affects only project bookings created AFTER this migration is applied, and only those
--     without a quotation (quotation projects get milestones from the quotation schedule).
--   • Existing bookings and milestones are NOT changed: no UPDATE / DELETE / ALTER TABLE here.
--   • Same safety settings as 005: SECURITY DEFINER, fixed search_path, not callable as RPC.
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_project_milestones()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  m1 NUMERIC(12,2);
  m2 NUMERIC(12,2);
BEGIN
  IF NEW.booking_type = 'project' AND NEW.quotation_id IS NULL THEN
    m1 := ROUND(NEW.total_amount * 0.30, 2);
    m2 := ROUND(NEW.total_amount * 0.40, 2);
    INSERT INTO public.milestones (booking_id, milestone_number, title, description, percentage, amount) VALUES
      (NEW.id, 1, 'Advance Payment',       'On acceptance of quotation', 30, m1),
      (NEW.id, 2, 'Work in Progress',      'Mid-project milestone',      40, m2),
      -- remainder on the last stage, so the three amounts always add up to the total
      (NEW.id, 3, 'Completion & Handover', 'On project completion',      30, NEW.total_amount - m1 - m2);
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger functions must not be callable as RPC endpoints (re-stated; CREATE OR REPLACE keeps grants).
REVOKE EXECUTE ON FUNCTION public.create_project_milestones() FROM PUBLIC, anon, authenticated;
