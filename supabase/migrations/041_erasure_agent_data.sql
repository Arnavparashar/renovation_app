-- ============================================================
-- Renozo — Account erasure covers referral-agent data (BUILD-PLAN T8.6, MOBILE-PRD Q-M11)
-- Migration: 041_erasure_agent_data.sql
--
-- Replaces public.execute_erasure() (028). Two 028 statements always failed, so no erasure could
-- complete; they are fixed here (steps 7 and 8, see comments). Other steps are unchanged.
-- New, before the summary:
--   A1. The agent's application (agent_applications) is DELETED: it is the agent's personal data
--       (name, phone, city, occupation, message) and has no retention need once decided.
--   A2. Commission records are KEPT (financial records, like bookings/payments) with the agent
--       link removed: agent_commissions.agent_id → NULL. Amount, status, dates and the lead stay.
--   A3. Leads the agent referred lose the link to the agent: renovation_requests.referred_by_agent_id
--       → NULL. The lead belongs to the referred client; their consent flag and timestamp stay.
-- The summary gains agent_application_deleted, agent_commissions_retained, referred_leads_detached
-- (counted BEFORE the links are removed). Security unchanged: SECURITY DEFINER, EXECUTE for
-- service_role only (the admin erasure route), search_path pinned.
-- ============================================================

CREATE OR REPLACE FUNCTION public.execute_erasure(p_request_id UUID, p_actor UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id            UUID;
  v_summary            JSONB := '{}';
  v_agent_application  INTEGER;
  v_agent_commissions  INTEGER;
  v_referred_leads     INTEGER;
BEGIN
  -- 1. Verify the request is in the correct state
  SELECT user_id INTO v_user_id
  FROM erasure_requests
  WHERE id = p_request_id AND status = 'approved';

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Erasure request % not found or not in approved state', p_request_id;
  END IF;

  -- Mark as executing
  UPDATE erasure_requests SET status = 'executing', executed_at = NOW(), executed_by = p_actor
  WHERE id = p_request_id;

  -- 2. Anonymise user_profiles (not deleted — referenced by bookings/payments/etc.)
  UPDATE user_profiles
  SET full_name  = 'Deleted User',
      phone      = NULL,
      city       = NULL,
      state      = NULL,
      avatar_url = NULL
  WHERE user_id = v_user_id;

  -- 3. Anonymise renovation_requests contact details (lead records retained for business records)
  UPDATE renovation_requests
  SET full_name            = 'Deleted',
      mobile               = 'REDACTED',
      email                = NULL,
      notes                = NULL,
      preferred_contact_time = NULL
  WHERE user_id = v_user_id;

  -- 4. Anonymise support_tickets (ticket threads retained for audit; contact stripped)
  UPDATE support_tickets
  SET name  = 'Deleted User',
      email = 'deleted@deleted',
      phone = NULL
  WHERE user_id = v_user_id;

  -- 5. Delete project_messages (personal communications)
  DELETE FROM project_messages WHERE sender_id = v_user_id;

  -- 6. Delete notification_logs (operational records no longer needed)
  DELETE FROM notification_logs WHERE user_id = v_user_id;

  -- 7. (028 deleted theme_saves by user_id, but theme_saves has no user column: saves are anonymous
  --    device ids (migration 020). That statement failed, so execute_erasure never completed for
  --    anyone. Nothing to erase there; the step is removed.)

  -- 8. Delete unpublished reviews. Published reviews are kept (rating + comment) and shown under the
  --    now-anonymised profile ('Deleted User'). (028 set homeowner_id = NULL, but the column is
  --    NOT NULL, so that statement failed for anyone with a published review.)
  DELETE FROM reviews WHERE homeowner_id = v_user_id AND published = FALSE;

  -- 9. Delete warranty_requests where still in 'new' state (no work begun)
  DELETE FROM warranty_requests WHERE user_id = v_user_id AND status = 'new';

  -- 10. Anonymise maintenance_requests contact info (retained for operational history)
  UPDATE maintenance_requests SET address_snapshot = 'REDACTED' WHERE user_id = v_user_id;

  -- A. Referral-agent data (040). Count first, then delete / detach.
  SELECT COUNT(*) INTO v_agent_application FROM agent_applications WHERE user_id = v_user_id;
  SELECT COUNT(*) INTO v_agent_commissions FROM agent_commissions WHERE agent_id = v_user_id;
  SELECT COUNT(*) INTO v_referred_leads FROM renovation_requests WHERE referred_by_agent_id = v_user_id;

  -- A1. The application is the agent's personal data: delete it.
  DELETE FROM agent_applications WHERE user_id = v_user_id;
  -- A2. Commissions are financial records: keep them, remove the agent link.
  UPDATE agent_commissions SET agent_id = NULL WHERE agent_id = v_user_id;
  -- A3. Referred leads belong to the client: keep them (and the client's consent), unlink the agent.
  UPDATE renovation_requests SET referred_by_agent_id = NULL WHERE referred_by_agent_id = v_user_id;

  -- 11. Build deletion summary
  SELECT jsonb_build_object(
    'user_id',                v_user_id,
    'user_profiles_anonymised', TRUE,
    'renovation_requests_anonymised', (SELECT COUNT(*) FROM renovation_requests WHERE user_id = v_user_id),
    'support_tickets_anonymised', (SELECT COUNT(*) FROM support_tickets WHERE user_id = v_user_id),
    'retained_bookings', (SELECT COUNT(*) FROM bookings WHERE homeowner_id = v_user_id),
    'retained_payments', (SELECT COUNT(*) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.homeowner_id = v_user_id),
    'retained_quotations', (SELECT COUNT(*) FROM quotations q JOIN renovation_requests r ON r.id = q.request_id WHERE r.user_id = v_user_id),
    'published_reviews_retained', (SELECT COUNT(*) FROM reviews WHERE homeowner_id = v_user_id AND published),
    'agent_application_deleted', v_agent_application > 0,
    'agent_commissions_retained', v_agent_commissions,
    'referred_leads_detached', v_referred_leads
  ) INTO v_summary;

  -- 12. Log the erasure
  INSERT INTO erasure_audit_log (request_id, actor_id, action, details)
  VALUES (p_request_id, p_actor, 'data_erased', v_summary);

  -- 13. Mark complete
  UPDATE erasure_requests
  SET status = 'completed', completed_at = NOW(), deletion_summary = v_summary
  WHERE id = p_request_id;

  RETURN v_summary;
END;
$$;

-- Unchanged from 028: only the admin API route (service role) may run it.
REVOKE EXECUTE ON FUNCTION public.execute_erasure(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_erasure(UUID, UUID) TO service_role;
