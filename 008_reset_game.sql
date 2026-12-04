-- ============================================================
-- Migration 008: reset_game() — one-click full game restart
-- ============================================================
-- The Comms user logs in with a LOCAL password (not Supabase Auth), so
-- auth.uid() is NULL for them and the "Comms manage groups" RLS policy
-- blocks any direct UPDATE/DELETE from the browser. This SECURITY DEFINER
-- function performs the reset server-side (bypassing RLS safely), mirroring
-- the crack_radio_code() pattern used elsewhere.
--
-- It puts EVERY group back to a clean slate:
--   • radio code NOT cracked
--   • frequency / final mission NOT completed
--   • points back to 0, stage back to the start, rank cleared
-- Team names, access codes, radio codes and assigned frequencies are kept.
-- ============================================================

CREATE OR REPLACE FUNCTION reset_game()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_groups INT;
BEGIN
  UPDATE groups
  SET radio_cracked            = false,
      radio_cracked_at         = NULL,
      puzzle_solved            = false,
      puzzle_solved_at         = NULL,
      puzzle_rank              = NULL,
      puzzle_unlocked          = false,
      frequency_unlocked       = false,
      hidden_location_found    = false,
      hidden_location_verified = false,
      checkpoints_completed    = 0,
      distinct_staff_visited   = '{}',
      points                   = 0,
      current_stage            = 'navigating',
      updated_at               = now();
  GET DIAGNOSTICS v_groups = ROW_COUNT;

  DELETE FROM puzzle_submissions;
  DELETE FROM checkpoint_visits;

  UPDATE group_progress
  SET current_step_index    = 0,
      current_route_step_id = NULL,
      status                = 'waiting',
      updated_at            = now();

  RETURN jsonb_build_object('ok', true, 'groups_reset', v_groups);
END;
$$;

GRANT EXECUTE ON FUNCTION reset_game() TO anon, authenticated;
