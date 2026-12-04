-- ============================================================
-- Migration 006: complete_frequency() — tune-the-radio completion
-- ============================================================
-- The final website step is NO LONGER a typed word. Players decode the runes
-- into a frequency, then TUNE a radio dial to that frequency number. Reaching
-- their assigned frequency completes the game.
--
-- This function checks the tuned value against frequency_assignments.frequency_value
-- SERVER-SIDE (so the true target / scoring can't be forged from the client),
-- awards the bonus to the first N groups, and is idempotent (re-tuning after
-- completion just returns the existing rank). Participants aren't in Supabase
-- Auth, so the group id is passed explicitly, mirroring crack_radio_code().
-- ============================================================

CREATE OR REPLACE FUNCTION complete_frequency(p_group_id UUID, p_tuned_value NUMERIC)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id    UUID := p_group_id;
  v_target      NUMERIC;
  v_already     BOOLEAN;
  v_rank        INT;
  v_bonus       INT;
  v_max_winners INT;
  v_min_score   INT;
  v_award       INT := 0;
  v_tolerance   NUMERIC := 0;  -- EXACT match required: only the precise frequency counts
BEGIN
  IF v_group_id IS NULL THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  SELECT puzzle_solved INTO v_already FROM groups WHERE id = v_group_id;

  -- Already completed — return their existing rank (idempotent)
  IF v_already THEN
    RETURN json_build_object('correct', TRUE, 'rank', (SELECT puzzle_rank FROM groups WHERE id = v_group_id));
  END IF;

  SELECT frequency_value INTO v_target FROM frequency_assignments WHERE group_id = v_group_id;
  IF v_target IS NULL THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  -- Must be EXACTLY on the assigned frequency. 65/68 near a target of 67 fail.
  IF abs(p_tuned_value - v_target) > v_tolerance THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  -- Tuned in. Rank among groups that have already completed.
  SELECT COUNT(*) + 1 INTO v_rank FROM groups WHERE puzzle_solved = TRUE;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'final_puzzle_bonus'), 10) INTO v_bonus;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'max_puzzle_winners'), 3) INTO v_max_winners;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'min_score'), 0) INTO v_min_score;

  IF v_rank <= v_max_winners THEN
    v_award := v_bonus;
  END IF;

  UPDATE groups SET
    puzzle_solved    = TRUE,
    puzzle_solved_at = now(),
    puzzle_rank      = v_rank,
    puzzle_unlocked  = TRUE,
    frequency_unlocked = TRUE,
    current_stage    = 'completed',
    points           = GREATEST(v_min_score, points + v_award),
    updated_at       = now()
  WHERE id = v_group_id;

  INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
  VALUES (v_group_id, 'TUNED:' || p_tuned_value::TEXT, TRUE, v_award);

  INSERT INTO audit_log (action, entity_type, group_id, reason, points_changed)
  VALUES ('Frequency Tuned', 'group', v_group_id, 'Tuned to assigned frequency — rank #' || v_rank, v_award);

  RETURN json_build_object('correct', TRUE, 'rank', v_rank);
END;
$$;

GRANT EXECUTE ON FUNCTION complete_frequency(UUID, NUMERIC) TO anon, authenticated;
