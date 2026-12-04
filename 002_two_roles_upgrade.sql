-- ============================================================
-- The Light of Day — Upgrade to the TWO-ROLE model
-- ============================================================
-- Run this ONLY if you already created your database with the old
-- 4-role schema (admin / oracle / comm / participant).
--
-- Fresh installs do NOT need this file — the updated 001_initial_schema.sql
-- already creates the two-role model.
--
-- This script:
--   1. Converts every admin/oracle/comm account into a single 'comms' role
--   2. Swaps the role CHECK constraints to allow only participant + comms
--   3. Drops ALL existing RLS policies on the game tables and recreates them
--      for the two-role model
--   4. Adds the secure server-side functions (redeem_group_code,
--      get_my_frequency, submit_puzzle_answer)
-- It is safe to run more than once.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Migrate existing data
-- ------------------------------------------------------------
-- Collapse all staff/admin roles into 'comms'
UPDATE profiles SET role = 'comms' WHERE role IN ('admin', 'oracle', 'comm');

-- ------------------------------------------------------------
-- 2. Swap CHECK constraints
-- ------------------------------------------------------------
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('participant', 'comms'));

-- staff.role becomes a free label (default 'comms'); drop the old restriction
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_role_check;
ALTER TABLE staff ALTER COLUMN role SET DEFAULT 'comms';
UPDATE staff SET role = 'comms' WHERE role IN ('oracle', 'comm');

-- ------------------------------------------------------------
-- 2b. Make the auto-profile helper robust (fixes "Database error
--     creating new user") and allow null email for anonymous users.
-- ------------------------------------------------------------
ALTER TABLE profiles ALTER COLUMN email DROP NOT NULL;

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, display_name)
  VALUES (NEW.id, COALESCE(NEW.email, ''), 'participant', '')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 3. Helper functions
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_comms()
RETURNS BOOLEAN AS $$
  SELECT COALESCE((SELECT role = 'comms' FROM profiles WHERE id = auth.uid()), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_user_group_id()
RETURNS UUID AS $$
  SELECT group_id FROM group_members WHERE user_id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ------------------------------------------------------------
-- 4. Drop ALL existing policies on the game tables, then recreate
-- ------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
  tbls TEXT[] := ARRAY[
    'profiles','groups','group_members','staff','checkpoints','challenges',
    'clues','routes','route_steps','group_progress','checkpoint_visits',
    'game_state','game_config','hidden_location','frequency_assignments',
    'puzzle_submissions','audit_log'
  ];
  t TEXT;
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    FOR r IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, t);
    END LOOP;
  END LOOP;
END $$;

-- PROFILES
CREATE POLICY "Users read own profile" ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Comms read all profiles" ON profiles FOR SELECT USING (is_comms());
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Comms update any profile" ON profiles FOR UPDATE USING (is_comms());

-- GROUPS
CREATE POLICY "Participants read own group" ON groups FOR SELECT USING (id = get_user_group_id());
CREATE POLICY "Comms read all groups" ON groups FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage groups" ON groups FOR ALL USING (is_comms());

-- GROUP MEMBERS
CREATE POLICY "Participants read own membership" ON group_members FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Comms manage members" ON group_members FOR ALL USING (is_comms());

-- STAFF
CREATE POLICY "Comms read staff" ON staff FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage staff" ON staff FOR ALL USING (is_comms());

-- CHECKPOINTS
CREATE POLICY "Comms read checkpoints" ON checkpoints FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage checkpoints" ON checkpoints FOR ALL USING (is_comms());

-- CHALLENGES
CREATE POLICY "Comms read challenges" ON challenges FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage challenges" ON challenges FOR ALL USING (is_comms());

-- CLUES
CREATE POLICY "Comms manage clues" ON clues FOR ALL USING (is_comms());
CREATE POLICY "Participants read reached clues" ON clues FOR SELECT USING (
  id IN (
    SELECT rs.clue_id FROM route_steps rs
    JOIN routes r ON rs.route_id = r.id
    JOIN group_progress gp ON gp.group_id = r.group_id
    WHERE r.group_id = get_user_group_id()
      AND rs.step_order <= gp.current_step_index
  )
);

-- ROUTES
CREATE POLICY "Comms manage routes" ON routes FOR ALL USING (is_comms());
CREATE POLICY "Participants read own route" ON routes FOR SELECT USING (group_id = get_user_group_id());

-- ROUTE STEPS
CREATE POLICY "Comms manage route steps" ON route_steps FOR ALL USING (is_comms());
CREATE POLICY "Participants read reached steps" ON route_steps FOR SELECT USING (
  route_id IN (SELECT id FROM routes WHERE group_id = get_user_group_id())
  AND step_order <= COALESCE(
    (SELECT current_step_index FROM group_progress WHERE group_id = get_user_group_id()), 0
  )
);

-- GROUP PROGRESS
CREATE POLICY "Participants read own progress" ON group_progress FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all progress" ON group_progress FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage progress" ON group_progress FOR ALL USING (is_comms());

-- CHECKPOINT VISITS
CREATE POLICY "Participants read own visits" ON checkpoint_visits FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all visits" ON checkpoint_visits FOR SELECT USING (is_comms());
CREATE POLICY "Comms insert visits" ON checkpoint_visits FOR INSERT WITH CHECK (is_comms());
CREATE POLICY "Comms manage visits" ON checkpoint_visits FOR ALL USING (is_comms());

-- GAME STATE
CREATE POLICY "Everyone reads game state" ON game_state FOR SELECT USING (TRUE);
CREATE POLICY "Comms update game state" ON game_state FOR UPDATE USING (is_comms());

-- GAME CONFIG
CREATE POLICY "Everyone reads config" ON game_config FOR SELECT USING (TRUE);
CREATE POLICY "Comms manage config" ON game_config FOR ALL USING (is_comms());

-- HIDDEN LOCATION
CREATE POLICY "Comms manage hidden location" ON hidden_location FOR ALL USING (is_comms());
CREATE POLICY "Eligible participants read hidden location" ON hidden_location FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM groups g
    WHERE g.id = get_user_group_id()
      AND g.checkpoints_completed >= (
        SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'checkpoints_required'), 7)
      )
  )
);

-- FREQUENCY ASSIGNMENTS (Comms only — participants use get_my_frequency())
CREATE POLICY "Comms manage frequencies" ON frequency_assignments FOR ALL USING (is_comms());

-- PUZZLE SUBMISSIONS
CREATE POLICY "Participants read own submissions" ON puzzle_submissions FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all submissions" ON puzzle_submissions FOR SELECT USING (is_comms());

-- AUDIT LOG
CREATE POLICY "Comms read audit log" ON audit_log FOR SELECT USING (is_comms());
CREATE POLICY "Authenticated insert audit log" ON audit_log FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ------------------------------------------------------------
-- 5. Secure server-side functions
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION redeem_group_code(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_group_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id INTO v_group_id FROM groups
  WHERE upper(access_code) = upper(btrim(p_code)) AND is_active = TRUE;
  IF v_group_id IS NULL THEN RETURN NULL; END IF;
  INSERT INTO group_members (user_id, group_id)
  VALUES (auth.uid(), v_group_id)
  ON CONFLICT (user_id) DO UPDATE SET group_id = EXCLUDED.group_id;
  RETURN v_group_id;
END;
$$;

CREATE OR REPLACE FUNCTION get_my_frequency()
RETURNS TABLE (frequency_display TEXT, frequency_value NUMERIC, numerical_sequence INT[])
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT f.frequency_display, f.frequency_value, f.numerical_sequence
  FROM frequency_assignments f WHERE f.group_id = get_user_group_id();
$$;

CREATE OR REPLACE FUNCTION submit_puzzle_answer(p_answer TEXT)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_group_id UUID := get_user_group_id();
  v_correct TEXT; v_already BOOLEAN; v_rank INT;
  v_bonus INT; v_max_winners INT; v_min_score INT; v_award INT := 0;
BEGIN
  IF v_group_id IS NULL THEN RAISE EXCEPTION 'No group for this user'; END IF;
  SELECT puzzle_solved INTO v_already FROM groups WHERE id = v_group_id;
  IF v_already THEN
    RETURN json_build_object('correct', TRUE, 'rank', (SELECT puzzle_rank FROM groups WHERE id = v_group_id));
  END IF;
  SELECT correct_answer INTO v_correct FROM frequency_assignments WHERE group_id = v_group_id;
  IF v_correct IS NULL THEN RETURN json_build_object('correct', FALSE, 'rank', NULL); END IF;

  IF upper(btrim(p_answer)) <> upper(btrim(v_correct)) THEN
    INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
    VALUES (v_group_id, upper(btrim(p_answer)), FALSE, 0);
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  SELECT COUNT(*) + 1 INTO v_rank FROM groups WHERE puzzle_solved = TRUE;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'final_puzzle_bonus'), 10) INTO v_bonus;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'max_puzzle_winners'), 3) INTO v_max_winners;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'min_score'), 0) INTO v_min_score;
  IF v_rank <= v_max_winners THEN v_award := v_bonus; END IF;

  UPDATE groups SET
    puzzle_solved = TRUE, puzzle_solved_at = now(), puzzle_rank = v_rank,
    puzzle_unlocked = TRUE, current_stage = 'completed',
    points = GREATEST(v_min_score, points + v_award), updated_at = now()
  WHERE id = v_group_id;

  INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
  VALUES (v_group_id, upper(btrim(p_answer)), TRUE, v_award);
  INSERT INTO audit_log (action, entity_type, group_id, reason, points_changed)
  VALUES ('Puzzle Solved', 'group', v_group_id, 'Rank #' || v_rank, v_award);

  RETURN json_build_object('correct', TRUE, 'rank', v_rank);
END;
$$;

GRANT EXECUTE ON FUNCTION redeem_group_code(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_my_frequency() TO authenticated;
GRANT EXECUTE ON FUNCTION submit_puzzle_answer(TEXT) TO authenticated;

-- ------------------------------------------------------------
-- 6. Table privileges (RLS still controls row access)
-- ------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;
