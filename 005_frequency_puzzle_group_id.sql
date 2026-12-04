-- ============================================================
-- Migration 005: frequency + final-puzzle functions take explicit group_id
-- ============================================================
-- Participants join via a group access code and are NOT in Supabase Auth, so
-- auth.uid() / get_user_group_id() are NULL for them. The original
-- get_my_frequency() and submit_puzzle_answer() relied on auth.uid(), so they
-- never worked for participants. These replacements accept the group id
-- explicitly, mirroring crack_radio_code(p_code, p_group_id) from migration 004.
--
-- SECURITY: both run SECURITY DEFINER. get_my_frequency never returns the
-- secret correct_answer. submit_puzzle_answer checks the word server-side so
-- the answer never leaves the database, awards the bonus to the first N correct
-- groups, and prevents duplicate awards.
-- ============================================================

-- Remove the old auth-based signatures so there is exactly ONE version of each.
DROP FUNCTION IF EXISTS get_my_frequency();
DROP FUNCTION IF EXISTS submit_puzzle_answer(TEXT);

-- ────────────────────────────────────────────────────────────
-- Return a group's frequency WITHOUT the secret answer.
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_my_frequency(p_group_id UUID)
RETURNS TABLE (
  frequency_display  TEXT,
  frequency_value    NUMERIC,
  numerical_sequence INT[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.frequency_display, f.frequency_value, f.numerical_sequence
  FROM frequency_assignments f
  WHERE f.group_id = p_group_id;
$$;

GRANT EXECUTE ON FUNCTION get_my_frequency(UUID) TO anon, authenticated;

-- ────────────────────────────────────────────────────────────
-- Check a final puzzle answer SERVER-SIDE for a given group.
-- Returns JSON: { correct: bool, rank: int|null }.
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION submit_puzzle_answer(p_answer TEXT, p_group_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id   UUID := p_group_id;
  v_correct    TEXT;
  v_is_correct BOOLEAN;
  v_already    BOOLEAN;
  v_rank       INT;
  v_bonus      INT;
  v_max_winners INT;
  v_min_score  INT;
  v_points     INT;
  v_award      INT := 0;
BEGIN
  IF v_group_id IS NULL THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  SELECT puzzle_solved, points INTO v_already, v_points FROM groups WHERE id = v_group_id;

  -- Already solved — return their existing rank (idempotent)
  IF v_already THEN
    RETURN json_build_object('correct', TRUE, 'rank', (SELECT puzzle_rank FROM groups WHERE id = v_group_id));
  END IF;

  SELECT correct_answer INTO v_correct FROM frequency_assignments WHERE group_id = v_group_id;
  IF v_correct IS NULL THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  v_is_correct := upper(btrim(p_answer)) = upper(btrim(v_correct));

  -- Wrong answer — record the attempt, no award
  IF NOT v_is_correct THEN
    INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
    VALUES (v_group_id, upper(btrim(p_answer)), FALSE, 0);
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  -- Correct — rank among solved groups (this group becomes the next in order)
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
    current_stage    = 'completed',
    points           = GREATEST(v_min_score, points + v_award),
    updated_at       = now()
  WHERE id = v_group_id;

  INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
  VALUES (v_group_id, upper(btrim(p_answer)), TRUE, v_award);

  INSERT INTO audit_log (action, entity_type, group_id, reason, points_changed)
  VALUES ('Puzzle Solved', 'group', v_group_id, 'Rank #' || v_rank, v_award);

  RETURN json_build_object('correct', TRUE, 'rank', v_rank);
END;
$$;

GRANT EXECUTE ON FUNCTION submit_puzzle_answer(TEXT, UUID) TO anon, authenticated;
