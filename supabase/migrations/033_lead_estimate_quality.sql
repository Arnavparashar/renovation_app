-- ============================================================
-- HomeServe — Store the cost estimator's finish tier on the lead
-- Migration: 033_lead_estimate_quality.sql
--
-- The estimator (/estimate) sends a finish tier with a saved estimate, but until now it only
-- survived as free text in `notes`. This adds a nullable column with the four tiers used by
-- src/lib/estimate.ts (QUALITY_TIERS). Existing rows are unchanged (NULL).
--
-- Scope: one ADD COLUMN with a CHECK. No data change, no policy change: renovation_requests
-- keeps its existing RLS (owner/admin read; inserts only through the server route).
-- ============================================================

ALTER TABLE public.renovation_requests
  ADD COLUMN IF NOT EXISTS estimate_quality TEXT
  CONSTRAINT renovation_requests_estimate_quality_check
  CHECK (estimate_quality IN ('Essential', 'Standard', 'Premium', 'Luxury'));

COMMENT ON COLUMN public.renovation_requests.estimate_quality IS
  'Finish tier chosen in the cost estimator (src/lib/estimate.ts QUALITY_TIERS); NULL when the lead did not come from the estimator.';
