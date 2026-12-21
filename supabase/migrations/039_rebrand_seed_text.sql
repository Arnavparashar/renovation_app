-- ============================================================
-- Renozo — Rebrand the seeded customer-facing text (data only)
-- Migration: 039_rebrand_seed_text.sql
--
-- The product was renamed from HomeServe to Renozo (2026-11-29). Migration 014 seeded
-- maintenance services and plans whose text says "HomeServe"; this replaces that word with
-- "Renozo" in those seeded rows only. Migration 006 (service catalogue) seeded no text that
-- contains the name, so it needs no update.
--
-- Data only: no schema change. Only the 12 services and 3 plans seeded by 014 (matched by
-- slug / code) are touched, and only when one of their customer-facing text fields still
-- contains "HomeServe". Running it again changes nothing.
-- Internal values ('homeserve' in actor_role / sender_role / message_sender) are not touched.
-- ============================================================

UPDATE maintenance_services
SET
  name        = replace(name, 'HomeServe', 'Renozo'),
  summary     = replace(summary, 'HomeServe', 'Renozo'),
  description = replace(description, 'HomeServe', 'Renozo'),
  inclusions  = ARRAY(SELECT replace(x, 'HomeServe', 'Renozo') FROM unnest(inclusions) WITH ORDINALITY AS t(x, n) ORDER BY n),
  exclusions  = ARRAY(SELECT replace(x, 'HomeServe', 'Renozo') FROM unnest(exclusions) WITH ORDINALITY AS t(x, n) ORDER BY n)
WHERE slug IN (
    'plumbing-visit', 'electrical-visit', 'carpentry-visit', 'ac-servicing', 'appliance-servicing',
    'pest-control', 'deep-cleaning', 'painting-touchups', 'waterproofing-inspection',
    'bathroom-maintenance', 'kitchen-maintenance', 'home-inspection'
  )
  AND (
    name LIKE '%HomeServe%'
    OR summary LIKE '%HomeServe%'
    OR description LIKE '%HomeServe%'
    OR array_to_string(inclusions, chr(31)) LIKE '%HomeServe%'
    OR array_to_string(exclusions, chr(31)) LIKE '%HomeServe%'
  );

UPDATE maintenance_plans
SET
  name              = replace(name, 'HomeServe', 'Renozo'),
  tagline           = replace(tagline, 'HomeServe', 'Renozo'),
  description       = replace(description, 'HomeServe', 'Renozo'),
  emergency_notes   = replace(emergency_notes, 'HomeServe', 'Renozo'),
  eligibility_notes = replace(eligibility_notes, 'HomeServe', 'Renozo'),
  benefits          = ARRAY(SELECT replace(x, 'HomeServe', 'Renozo') FROM unnest(benefits) WITH ORDINALITY AS t(x, n) ORDER BY n),
  exclusions        = ARRAY(SELECT replace(x, 'HomeServe', 'Renozo') FROM unnest(exclusions) WITH ORDINALITY AS t(x, n) ORDER BY n)
WHERE code IN ('essential', 'plus', 'complete')
  AND (
    name LIKE '%HomeServe%'
    OR coalesce(tagline, '') LIKE '%HomeServe%'
    OR description LIKE '%HomeServe%'
    OR coalesce(emergency_notes, '') LIKE '%HomeServe%'
    OR coalesce(eligibility_notes, '') LIKE '%HomeServe%'
    OR array_to_string(benefits, chr(31)) LIKE '%HomeServe%'
    OR array_to_string(exclusions, chr(31)) LIKE '%HomeServe%'
  );
