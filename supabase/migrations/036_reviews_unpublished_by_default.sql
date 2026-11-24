-- ============================================================
-- HomeServe — Reviews need admin approval before they are public
-- Migration: 036_reviews_unpublished_by_default.sql
--
-- Owner decision (PRD Q14, 2026-11-23): a review is published only after an admin approves it.
-- Until now reviews.published defaulted to TRUE (015), so every review went straight to the
-- public home-page testimonials.
--
-- Change: the column default becomes FALSE. Rows that already exist keep their current value
-- (production has none). The "reviews: select" policy is unchanged: the public sees published
-- rows only; a customer always sees their own; admins see all. Admins publish by setting
-- published = true (admin UI: BUILD-PLAN T6.7).
-- ============================================================

ALTER TABLE public.reviews ALTER COLUMN published SET DEFAULT false;
