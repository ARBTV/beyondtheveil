-- ============================================================
-- RESET ALL GROUP PROGRESS  (full game restart)
-- Run this in the Supabase dashboard → SQL Editor → "New query".
-- (The SQL Editor runs as a privileged role, so it bypasses RLS.)
--
-- This puts EVERY group back to a clean slate:
--   • radio code NOT cracked
--   • frequency / final mission NOT completed
--   • points back to 0, stage back to the start, rank cleared
-- It does NOT change team names, access codes, radio codes, or the
-- assigned frequencies — only the per-group PROGRESS is wiped.
-- ============================================================

-- 1. Reset the groups' progress fields
UPDATE groups
SET radio_cracked       = false,
    radio_cracked_at    = NULL,
    puzzle_solved        = false,
    puzzle_solved_at     = NULL,
    puzzle_rank          = NULL,
    puzzle_unlocked      = false,
    frequency_unlocked   = false,
    hidden_location_found    = false,
    hidden_location_verified = false,
    checkpoints_completed = 0,
    distinct_staff_visited = '{}',
    points               = 0,
    current_stage        = 'navigating',
    updated_at           = now();

-- 2. Clear the records tied to a past run
DELETE FROM puzzle_submissions;
DELETE FROM checkpoint_visits;

-- 3. Send every group's step tracker back to the beginning
UPDATE group_progress
SET current_step_index  = 0,
    current_route_step_id = NULL,
    status              = 'waiting',
    updated_at          = now();

-- ------------------------------------------------------------
-- Verify the result (all 10 rows should show false / 0 / null):
-- ------------------------------------------------------------
SELECT group_number, team_name, radio_cracked, puzzle_solved, puzzle_rank, points, current_stage
FROM groups
ORDER BY group_number;
