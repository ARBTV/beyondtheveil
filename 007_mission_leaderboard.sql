-- ============================================================
-- Migration 007: mission-complete leaderboard
-- ============================================================
-- The leaderboard should list ONLY groups that have finished the whole run:
-- cracked the radio code AND tuned the frequency. complete_frequency() sets
-- puzzle_solved = TRUE (and puzzle_solved_at) only after a correct tune, and it
-- can only be reached once the code is cracked — so puzzle_solved is the single
-- "fully done" flag. Groups are ranked by WHEN they completed.
--
-- Safe: only exposes group_number, team_name, completion time and rank — no
-- codes, frequencies, or answers.
-- ============================================================

CREATE OR REPLACE FUNCTION get_mission_leaderboard()
RETURNS TABLE (
  rank          INT,
  group_number  INT,
  team_name     TEXT,
  completed_at  TIMESTAMPTZ,
  puzzle_rank   INT,
  seconds_taken NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ROW_NUMBER() OVER (ORDER BY g.puzzle_solved_at ASC)::INT AS rank,
    g.group_number,
    g.team_name::TEXT,
    g.puzzle_solved_at                                        AS completed_at,
    g.puzzle_rank,
    EXTRACT(EPOCH FROM (g.puzzle_solved_at - gs.game_start_time))::NUMERIC AS seconds_taken
  FROM groups g
  CROSS JOIN (SELECT game_start_time FROM game_state LIMIT 1) gs
  WHERE g.puzzle_solved = TRUE
    AND g.puzzle_solved_at IS NOT NULL
  ORDER BY g.puzzle_solved_at ASC;
$$;

GRANT EXECUTE ON FUNCTION get_mission_leaderboard() TO anon, authenticated;
