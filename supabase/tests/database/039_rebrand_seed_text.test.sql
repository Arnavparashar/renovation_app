-- 039: the text seeded by 014 says "Renozo", not "HomeServe"; nothing else changed.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

SELECT plan(7);

SELECT is((SELECT count(*)::int FROM maintenance_services
           WHERE concat_ws(' ', name, summary, description, array_to_string(inclusions, ' '),
                           array_to_string(exclusions, ' ')) LIKE '%HomeServe%'),
  0, 'no maintenance service text says HomeServe');
SELECT is((SELECT count(*)::int FROM maintenance_plans
           WHERE concat_ws(' ', name, tagline, description, emergency_notes, eligibility_notes,
                           array_to_string(benefits, ' '), array_to_string(exclusions, ' ')) LIKE '%HomeServe%'),
  0, 'no maintenance plan text says HomeServe');

SELECT is((SELECT count(*)::int FROM maintenance_services WHERE description LIKE '%Renozo%'),
  12, 'the 12 seeded service descriptions now say Renozo');
SELECT is((SELECT description FROM maintenance_plans WHERE code = 'complete'),
  'For homeowners who want the most comprehensive ongoing home-care experience Renozo offers.',
  'the Complete plan description says Renozo');
SELECT is((SELECT description FROM maintenance_services WHERE slug = 'plumbing-visit'),
  'A Renozo team member visits, finds the cause of the plumbing problem you report and carries out the repair on site where it is practical. If the fix needs materials or wider work, you get the scope and cost before anything proceeds.',
  'only the name changed in the plumbing description');

-- Internal values are unchanged: 'homeserve' is still the accepted actor/sender value.
SELECT ok('homeserve' = ANY (enum_range(NULL::message_sender)::text[]), 'message_sender still has homeserve');
SELECT has_column('public', 'maintenance_plans', 'requires_homeserve_project', 'column name unchanged');

SELECT * FROM finish();
ROLLBACK;
