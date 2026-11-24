-- ============================================================
-- HomeServe — Accept a quotation in one transaction
-- Migration: 038_accept_quotation_function.sql
--
-- BUILD-PLAN T2.1a. Until now POST /api/quotations/[id]/accept made four separate calls
-- (claim quotation → create booking → create milestones → mark lead won) and undid earlier steps
-- by hand when a later one failed. A crash between calls could still leave partial state
-- (an accepted quotation without a project, or a project without milestones).
--
-- New: public.accept_quotation() does all four steps in ONE transaction. Any error rolls back
-- every step, so there is never partial state.
--
--   p_quotation_id    the quotation to accept
--   p_homeowner_id    the signed-in customer (the route has already checked, under RLS, that the
--                     quotation is theirs)
--   p_booking_number  new project number (made by the route, e.g. HSP-20261124-1234)
--   p_city            city for the booking (derived by the route from the project address)
--   p_milestones      JSON array of milestone rows built by the route (src/lib/quotations/
--                     milestones.ts): milestone_number, title, description, percentage, amount, notes
--   returns           the new booking id
--
-- Errors (custom SQLSTATE, mapped to HTTP codes by the route):
--   HS409  the quotation is no longer 'sent' or 'viewed' (already accepted, double click) → 409
--   HS422  p_milestones is empty or not an array → 422
--
-- Safety: SECURITY INVOKER (runs with the caller's rights: only service_role may call it),
-- search_path is empty and every name is schema-qualified. EXECUTE is revoked from everyone and
-- granted to service_role only, explicitly (production gives new functions no grants).
-- Booking fields come from the quotation row in the database, never from the client.
-- No table, column or policy changes.
-- ============================================================

CREATE OR REPLACE FUNCTION public.accept_quotation(
  p_quotation_id   UUID,
  p_homeowner_id   UUID,
  p_booking_number TEXT,
  p_city           TEXT,
  p_milestones     JSONB
)
RETURNS UUID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  q          public.quotations%ROWTYPE;
  v_booking  UUID;
  v_now      TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF p_milestones IS NULL OR pg_catalog.jsonb_typeof(p_milestones) <> 'array'
     OR pg_catalog.jsonb_array_length(p_milestones) = 0 THEN
    RAISE EXCEPTION 'accept_quotation: no milestones given' USING ERRCODE = 'HS422';
  END IF;

  -- 1. Claim: only one caller can move the quotation out of 'sent'/'viewed' (row lock + WHERE).
  UPDATE public.quotations
     SET status = 'accepted', accepted_at = v_now
   WHERE id = p_quotation_id
     AND status IN ('sent', 'viewed')
  RETURNING * INTO q;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'accept_quotation: quotation % is not open', p_quotation_id USING ERRCODE = 'HS409';
  END IF;

  -- 2. The project (booking), from the quotation's stored values.
  INSERT INTO public.bookings (
    booking_number, homeowner_id, service_id, service_category, booking_type, status,
    description, address, city, scheduled_date, scheduled_time,
    total_amount, paid_amount, request_id, quotation_id, project_title, area_sqft
  ) VALUES (
    p_booking_number, p_homeowner_id, NULL, 'Civil Work', 'project', 'payment_pending',
    COALESCE(q.project_scope, q.project_title), q.project_address,
    COALESCE(NULLIF(pg_catalog.btrim(p_city), ''), 'Delhi'),
    (v_now AT TIME ZONE 'UTC')::date, '09:00',
    q.total_amount, 0, q.request_id, q.id, q.project_title, q.project_area_sqft
  )
  RETURNING id INTO v_booking;

  -- 3. Its payment milestones. (The 031 trigger adds none: quotation_id is set.)
  INSERT INTO public.milestones (booking_id, milestone_number, title, description, percentage, amount, status, notes)
  SELECT v_booking, m.milestone_number, m.title, m.description, m.percentage, m.amount, 'pending', m.notes
    FROM pg_catalog.jsonb_to_recordset(p_milestones)
         AS m(milestone_number SMALLINT, title TEXT, description TEXT, percentage SMALLINT, amount NUMERIC, notes TEXT);

  -- 4. The lead is won.
  IF q.request_id IS NOT NULL THEN
    UPDATE public.renovation_requests SET status = 'won', won_at = v_now WHERE id = q.request_id;
  END IF;

  RETURN v_booking;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_quotation(UUID, UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_quotation(UUID, UUID, TEXT, TEXT, JSONB) TO service_role;
