-- ============================================================
-- Migration 004: radio crack timestamp + rank + leaderboard RPC
-- ============================================================

-- 1. Add cracked_at timestamp so we can rank by order
ALTER TABLE groups
  ADD COLUMN IF NOT EXISTS radio_cracked_at TIMESTAMPTZ;

-- 2. Update crack_radio_code() to also set radio_cracked_at and return rank.
--    Participants join via a group access code and are NOT in Supabase Auth,
--    so the group id is passed in explicitly (auth.uid() would be null for them).
--    Drop the old auth-based signature first so there is only ONE version.
DROP FUNCTION IF EXISTS crack_radio_code(TEXT);

CREATE OR REPLACE FUNCTION crack_radio_code(p_code TEXT, p_group_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id  UUID    := p_group_id;
  v_expected  TEXT;
  v_already   BOOLEAN;
  v_rank      INT;
BEGIN
  IF v_group_id IS NULL THEN
    RETURN jsonb_build_object('cracked', false, 'rank', null);
  END IF;

  SELECT radio_code, radio_cracked
  INTO v_expected, v_already
  FROM groups
  WHERE id = v_group_id;

  -- Already cracked — compute their existing rank and return it
  IF v_already THEN
    SELECT count(*) + 1 INTO v_rank
    FROM groups
    WHERE radio_cracked = TRUE
      AND radio_cracked_at < (SELECT radio_cracked_at FROM groups WHERE id = v_group_id);
    RETURN jsonb_build_object('cracked', true, 'rank', v_rank);
  END IF;

  -- Wrong code
  IF upper(btrim(p_code)) <> upper(btrim(v_expected)) THEN
    RETURN jsonb_build_object('cracked', false, 'rank', null);
  END IF;

  -- Correct — persist flag + timestamp
  UPDATE groups
  SET radio_cracked    = TRUE,
      radio_cracked_at = now(),
      updated_at       = now()
  WHERE id = v_group_id;

  -- Rank = how many cracked BEFORE this group (including now = count of all cracked)
  SELECT count(*) INTO v_rank
  FROM groups
  WHERE radio_cracked = TRUE;

  INSERT INTO audit_log (action, entity_type, group_id, reason)
  VALUES ('Radio Code Cracked', 'group', v_group_id,
          'Group entered correct radio code — rank #' || v_rank);

  RETURN jsonb_build_object('cracked', true, 'rank', v_rank);
END;
$$;

GRANT EXECUTE ON FUNCTION crack_radio_code(TEXT, UUID) TO authenticated, anon;

-- 3. Public leaderboard RPC — returns all cracked groups ordered by time
--    Safe: only exposes team_name, group_number, and cracked_at (no codes/answers)
CREATE OR REPLACE FUNCTION get_radio_crack_leaderboard()
RETURNS TABLE (
  rank          INT,
  group_number  INT,
  team_name     TEXT,
  cracked_at    TIMESTAMPTZ,
  seconds_taken NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ROW_NUMBER() OVER (ORDER BY radio_cracked_at ASC)::INT AS rank,
    g.group_number,
    g.team_name::TEXT,
    g.radio_cracked_at                                       AS cracked_at,
    EXTRACT(EPOCH FROM (g.radio_cracked_at - gs.game_start_time))::NUMERIC AS seconds_taken
  FROM groups g
  CROSS JOIN (SELECT game_start_time FROM game_state LIMIT 1) gs
  WHERE g.radio_cracked = TRUE
    AND g.radio_cracked_at IS NOT NULL
  ORDER BY g.radio_cracked_at ASC;
$$;

GRANT EXECUTE ON FUNCTION get_radio_crack_leaderboard() TO authenticated, anon;
