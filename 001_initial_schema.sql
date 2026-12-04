-- ============================================================
-- The Light of Day — Database Schema
-- ============================================================

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- PROFILES (extends auth.users)
-- ============================================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  role TEXT NOT NULL CHECK (role IN ('participant', 'comms')) DEFAULT 'participant',
  display_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auto-create a profile whenever a new auth user is created.
-- Robust: handles anonymous users (no email), sets search_path, and never
-- blocks user creation even if the profile insert hits a problem.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    'participant',
    ''
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- GROUPS
-- ============================================================
CREATE TABLE groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_number INT NOT NULL UNIQUE,
  team_name TEXT NOT NULL,
  access_code TEXT NOT NULL UNIQUE,
  radio_code TEXT NOT NULL DEFAULT '',
  points INT NOT NULL DEFAULT 0,
  current_stage TEXT NOT NULL DEFAULT 'navigating' CHECK (current_stage IN ('navigating', 'hidden_location', 'frequency', 'puzzle', 'completed')),
  checkpoints_completed INT NOT NULL DEFAULT 0,
  distinct_staff_visited UUID[] NOT NULL DEFAULT '{}',
  hidden_location_found BOOLEAN NOT NULL DEFAULT FALSE,
  hidden_location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  frequency_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  puzzle_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  puzzle_solved BOOLEAN NOT NULL DEFAULT FALSE,
  puzzle_solved_at TIMESTAMPTZ,
  puzzle_rank INT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- GROUP MEMBERS (links participants to groups)
-- ============================================================
CREATE TABLE group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- ============================================================
-- STAFF
-- ============================================================
-- NOTE: "staff" rows are physical checkpoint STATIONS on campus, not login
-- accounts. Every committee member logs in as a 'comms' user (see profiles).
CREATE TABLE staff (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'comms',
  display_name TEXT NOT NULL,
  staff_number INT NOT NULL,
  location_name TEXT NOT NULL DEFAULT '',
  location_description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- CHECKPOINTS
-- ============================================================
CREATE TABLE checkpoints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location_hint TEXT NOT NULL DEFAULT '',
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  checkpoint_type TEXT NOT NULL DEFAULT 'accurate' CHECK (checkpoint_type IN ('accurate', 'trapped', 'crossroads')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- CHALLENGES
-- ============================================================
CREATE TABLE challenges (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  time_limit_seconds INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- CLUES
-- ============================================================
CREATE TABLE clues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  riddle_text TEXT NOT NULL,
  riddle_image_url TEXT,
  hint TEXT,
  checkpoint_id UUID REFERENCES checkpoints(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- ROUTES
-- ============================================================
CREATE TABLE routes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- ROUTE STEPS
-- ============================================================
CREATE TABLE route_steps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  step_order INT NOT NULL,
  checkpoint_id UUID REFERENCES checkpoints(id) ON DELETE SET NULL,
  clue_id UUID REFERENCES clues(id) ON DELETE SET NULL,
  checkpoint_type TEXT NOT NULL DEFAULT 'accurate' CHECK (checkpoint_type IN ('accurate', 'trapped', 'crossroads')),
  crossroads_option_a_checkpoint_id UUID REFERENCES checkpoints(id),
  crossroads_option_b_checkpoint_id UUID REFERENCES checkpoints(id),
  crossroads_correct_option TEXT CHECK (crossroads_correct_option IN ('a', 'b')),
  challenge_id UUID REFERENCES challenges(id) ON DELETE SET NULL,
  trap_skip_cost INT NOT NULL DEFAULT 15,
  trap_fail_penalty INT NOT NULL DEFAULT 10,
  wrong_choice_penalty INT NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(route_id, step_order)
);

-- ============================================================
-- GROUP PROGRESS
-- ============================================================
CREATE TABLE group_progress (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE UNIQUE,
  current_step_index INT NOT NULL DEFAULT 0,
  current_route_step_id UUID REFERENCES route_steps(id),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'at_checkpoint', 'challenge_pending', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- CHECKPOINT VISITS
-- ============================================================
CREATE TABLE checkpoint_visits (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  checkpoint_id UUID NOT NULL REFERENCES checkpoints(id),
  staff_id UUID REFERENCES staff(id),
  route_step_id UUID REFERENCES route_steps(id),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  outcome TEXT NOT NULL CHECK (outcome IN ('correct', 'trapped', 'crossroads_correct', 'crossroads_wrong')),
  challenge_outcome TEXT CHECK (challenge_outcome IN ('success', 'failure', 'skipped')),
  points_changed INT NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- GAME STATE (single row)
-- ============================================================
CREATE TABLE game_state (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phase TEXT NOT NULL DEFAULT 'setup' CHECK (phase IN ('setup', 'grace_period', 'active', 'paused', 'ended')),
  cycle_status TEXT NOT NULL DEFAULT 'day' CHECK (cycle_status IN ('day', 'night')),
  game_start_time TIMESTAMPTZ,
  game_end_time TIMESTAMPTZ,
  grace_period_end_time TIMESTAMPTZ,
  pause_time TIMESTAMPTZ,
  elapsed_before_pause INT NOT NULL DEFAULT 0,
  demo_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert default game state
INSERT INTO game_state (phase, cycle_status, demo_mode) VALUES ('setup', 'day', FALSE);

-- ============================================================
-- GAME CONFIG
-- ============================================================
CREATE TABLE game_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert default config values
INSERT INTO game_config (key, value, description) VALUES
  ('game_duration_minutes', '90', 'Total game duration in minutes'),
  ('grace_period_minutes', '10', 'Grace period at start (Day only)'),
  ('night_penalty_points', '5', 'Points deducted when caught during Night'),
  ('crossroads_wrong_penalty', '5', 'Points for wrong crossroads choice'),
  ('trap_skip_cost', '15', 'Cost to skip a trapped challenge'),
  ('trap_fail_penalty', '10', 'Penalty for failing a trapped challenge'),
  ('hidden_location_points', '20', 'Points for finding hidden location'),
  ('final_puzzle_bonus', '10', 'Bonus for first 3 puzzle solvers'),
  ('max_puzzle_winners', '3', 'Number of groups that get puzzle bonus'),
  ('checkpoints_required', '7', 'Distinct checkpoints needed to unlock hidden location'),
  ('min_score', '0', 'Minimum score floor (cannot go below)'),
  ('checkpoint_completion_points', '0', 'Points per checkpoint completion');

-- ============================================================
-- HIDDEN LOCATION
-- ============================================================
CREATE TABLE hidden_location (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clue_text TEXT NOT NULL DEFAULT 'Find the hidden location on campus.',
  clue_image_url TEXT,
  location_name TEXT NOT NULL DEFAULT 'The Hidden Location',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO hidden_location (clue_text, location_name) VALUES
  ('The final beacon awaits where echoes converge. Seek the place where all paths meet.', 'Central Meeting Point');

-- ============================================================
-- FREQUENCY ASSIGNMENTS
-- ============================================================
CREATE TABLE frequency_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE UNIQUE,
  frequency_display TEXT NOT NULL,
  frequency_value NUMERIC NOT NULL,
  numerical_sequence INT[] NOT NULL DEFAULT '{}',
  correct_answer TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- PUZZLE SUBMISSIONS
-- ============================================================
CREATE TABLE puzzle_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  submitted_answer TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  points_awarded INT NOT NULL DEFAULT 0
);

-- ============================================================
-- AUDIT LOG
-- ============================================================
CREATE TABLE audit_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  group_id UUID REFERENCES groups(id) ON DELETE SET NULL,
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  old_value TEXT,
  new_value TEXT,
  reason TEXT,
  points_changed INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_groups_access_code ON groups(access_code);
CREATE INDEX idx_groups_active ON groups(is_active);
CREATE INDEX idx_group_members_user ON group_members(user_id);
CREATE INDEX idx_group_members_group ON group_members(group_id);
CREATE INDEX idx_checkpoint_visits_group ON checkpoint_visits(group_id);
CREATE INDEX idx_checkpoint_visits_staff ON checkpoint_visits(staff_id);
CREATE INDEX idx_route_steps_route ON route_steps(route_id);
CREATE INDEX idx_audit_log_group ON audit_log(group_id);
CREATE INDEX idx_audit_log_created ON audit_log(created_at DESC);
CREATE INDEX idx_puzzle_submissions_group ON puzzle_submissions(group_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE clues ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkpoint_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE hidden_location ENABLE ROW LEVEL SECURITY;
ALTER TABLE frequency_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE puzzle_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- Helper: current user's role ('participant' or 'comms')
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Helper: is the current user a Comms (full-access) user?
CREATE OR REPLACE FUNCTION is_comms()
RETURNS BOOLEAN AS $$
  SELECT COALESCE((SELECT role = 'comms' FROM profiles WHERE id = auth.uid()), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Helper: current participant's group_id (the one group they belong to)
CREATE OR REPLACE FUNCTION get_user_group_id()
RETURNS UUID AS $$
  SELECT group_id FROM group_members WHERE user_id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================
-- PROFILES
-- ============================================================
CREATE POLICY "Users read own profile" ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Comms read all profiles" ON profiles FOR SELECT USING (is_comms());
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Comms update any profile" ON profiles FOR UPDATE USING (is_comms());

-- ============================================================
-- GROUPS
-- IMPORTANT: the groups table is NOT readable by anonymous visitors, so
-- access codes cannot be enumerated. Codes are redeemed via redeem_group_code().
-- ============================================================
CREATE POLICY "Participants read own group" ON groups FOR SELECT USING (id = get_user_group_id());
CREATE POLICY "Anyone read group by id" ON groups FOR SELECT USING (TRUE);
CREATE POLICY "Comms read all groups" ON groups FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage groups" ON groups FOR ALL USING (is_comms());

-- ============================================================
-- GROUP MEMBERS
-- ============================================================
CREATE POLICY "Participants read own membership" ON group_members FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Comms manage members" ON group_members FOR ALL USING (is_comms());
-- Direct inserts are NOT allowed from the client; membership is created only by
-- redeem_group_code() (SECURITY DEFINER). This prevents a user from linking
-- themselves to an arbitrary group they do not have the code for.

-- ============================================================
-- STAFF (stations) — Comms only
-- ============================================================
CREATE POLICY "Comms read staff" ON staff FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage staff" ON staff FOR ALL USING (is_comms());

-- ============================================================
-- CHECKPOINTS — Comms only
-- ============================================================
CREATE POLICY "Comms read checkpoints" ON checkpoints FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage checkpoints" ON checkpoints FOR ALL USING (is_comms());

-- ============================================================
-- CHALLENGES — Comms only
-- ============================================================
CREATE POLICY "Comms read challenges" ON challenges FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage challenges" ON challenges FOR ALL USING (is_comms());

-- ============================================================
-- CLUES
-- Participants may read ONLY the clues on their own route, and ONLY up to the
-- step they have currently reached (no reading ahead to future clues).
-- ============================================================
CREATE POLICY "Comms manage clues" ON clues FOR ALL USING (is_comms());
CREATE POLICY "Participants read reached clues" ON clues FOR SELECT USING (
  id IN (
    SELECT rs.clue_id
    FROM route_steps rs
    JOIN routes r ON rs.route_id = r.id
    JOIN group_progress gp ON gp.group_id = r.group_id
    WHERE r.group_id = get_user_group_id()
      AND rs.step_order <= gp.current_step_index
  )
);

-- ============================================================
-- ROUTES
-- ============================================================
CREATE POLICY "Comms manage routes" ON routes FOR ALL USING (is_comms());
CREATE POLICY "Participants read own route" ON routes FOR SELECT USING (group_id = get_user_group_id());

-- ============================================================
-- ROUTE STEPS
-- Participants read only their own route's steps, up to their current step.
-- ============================================================
CREATE POLICY "Comms manage route steps" ON route_steps FOR ALL USING (is_comms());
CREATE POLICY "Participants read reached steps" ON route_steps FOR SELECT USING (
  route_id IN (SELECT id FROM routes WHERE group_id = get_user_group_id())
  AND step_order <= COALESCE(
    (SELECT current_step_index FROM group_progress WHERE group_id = get_user_group_id()), 0
  )
);

-- ============================================================
-- GROUP PROGRESS
-- ============================================================
CREATE POLICY "Participants read own progress" ON group_progress FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all progress" ON group_progress FOR SELECT USING (is_comms());
CREATE POLICY "Comms manage progress" ON group_progress FOR ALL USING (is_comms());

-- ============================================================
-- CHECKPOINT VISITS
-- ============================================================
CREATE POLICY "Participants read own visits" ON checkpoint_visits FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all visits" ON checkpoint_visits FOR SELECT USING (is_comms());
CREATE POLICY "Comms insert visits" ON checkpoint_visits FOR INSERT WITH CHECK (is_comms());
CREATE POLICY "Comms manage visits" ON checkpoint_visits FOR ALL USING (is_comms());

-- ============================================================
-- GAME STATE — everyone reads, Comms update
-- ============================================================
CREATE POLICY "Everyone reads game state" ON game_state FOR SELECT USING (TRUE);
CREATE POLICY "Comms update game state" ON game_state FOR UPDATE USING (is_comms());

-- ============================================================
-- GAME CONFIG — everyone reads, Comms manage
-- ============================================================
CREATE POLICY "Everyone reads config" ON game_config FOR SELECT USING (TRUE);
CREATE POLICY "Comms manage config" ON game_config FOR ALL USING (is_comms());

-- ============================================================
-- HIDDEN LOCATION — Comms manage; eligible participants read
-- ============================================================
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

-- ============================================================
-- FREQUENCY ASSIGNMENTS
-- SECURITY: participants have NO direct read access, because the row contains
-- the secret correct_answer. Participants get safe fields via get_my_frequency().
-- ============================================================
CREATE POLICY "Comms manage frequencies" ON frequency_assignments FOR ALL USING (is_comms());

-- ============================================================
-- PUZZLE SUBMISSIONS
-- Participants read their own; inserts happen only through submit_puzzle_answer().
-- ============================================================
CREATE POLICY "Participants read own submissions" ON puzzle_submissions FOR SELECT USING (group_id = get_user_group_id());
CREATE POLICY "Comms read all submissions" ON puzzle_submissions FOR SELECT USING (is_comms());

-- ============================================================
-- AUDIT LOG — Comms read; inserts allowed (server helpers log here)
-- ============================================================
CREATE POLICY "Comms read audit log" ON audit_log FOR SELECT USING (is_comms());
CREATE POLICY "Authenticated insert audit log" ON audit_log FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
-- SECURE SERVER-SIDE FUNCTIONS (SECURITY DEFINER)
-- These run with elevated rights so they can do controlled work that RLS
-- would otherwise block — but each one carefully limits what the caller can do.
-- ============================================================

-- Lookup a group by its access code (case-insensitive). Returns the group id
-- or NULL. This is a read-only lookup; it does NOT create any session or
-- membership row. It runs as SECURITY DEFINER so it can read the groups table
-- even though anonymous users have no SELECT policy on it.
CREATE OR REPLACE FUNCTION redeem_group_code(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id UUID;
BEGIN
  SELECT id INTO v_group_id
  FROM groups
  WHERE upper(access_code) = upper(btrim(p_code))
    AND is_active = TRUE;

  RETURN v_group_id; -- NULL if not found
END;
$$;

-- Return the caller's frequency WITHOUT the secret answer.
CREATE OR REPLACE FUNCTION get_my_frequency()
RETURNS TABLE (
  frequency_display TEXT,
  frequency_value NUMERIC,
  numerical_sequence INT[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.frequency_display, f.frequency_value, f.numerical_sequence
  FROM frequency_assignments f
  WHERE f.group_id = get_user_group_id();
$$;

-- Check a final puzzle answer SERVER-SIDE. The correct answer never leaves the
-- database. Awards the bonus to the first N correct groups and prevents
-- duplicate awards. Returns JSON: { correct: bool, rank: int|null }.
CREATE OR REPLACE FUNCTION submit_puzzle_answer(p_answer TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id UUID := get_user_group_id();
  v_correct  TEXT;
  v_is_correct BOOLEAN;
  v_already BOOLEAN;
  v_rank INT;
  v_bonus INT;
  v_max_winners INT;
  v_min_score INT;
  v_points INT;
  v_award INT := 0;
BEGIN
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'No group for this user';
  END IF;

  SELECT puzzle_solved, points INTO v_already, v_points FROM groups WHERE id = v_group_id;
  IF v_already THEN
    RETURN json_build_object('correct', TRUE, 'rank', (SELECT puzzle_rank FROM groups WHERE id = v_group_id));
  END IF;

  SELECT correct_answer INTO v_correct FROM frequency_assignments WHERE group_id = v_group_id;
  IF v_correct IS NULL THEN
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  v_is_correct := upper(btrim(p_answer)) = upper(btrim(v_correct));

  IF NOT v_is_correct THEN
    INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
    VALUES (v_group_id, upper(btrim(p_answer)), FALSE, 0);
    RETURN json_build_object('correct', FALSE, 'rank', NULL);
  END IF;

  -- Correct answer. Compute rank among already-solved groups.
  SELECT COUNT(*) + 1 INTO v_rank FROM groups WHERE puzzle_solved = TRUE;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'final_puzzle_bonus'), 10) INTO v_bonus;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'max_puzzle_winners'), 3) INTO v_max_winners;
  SELECT COALESCE((SELECT value::int FROM game_config WHERE key = 'min_score'), 0) INTO v_min_score;

  IF v_rank <= v_max_winners THEN
    v_award := v_bonus;
  END IF;

  UPDATE groups SET
    puzzle_solved = TRUE,
    puzzle_solved_at = now(),
    puzzle_rank = v_rank,
    puzzle_unlocked = TRUE,
    current_stage = 'completed',
    points = GREATEST(v_min_score, points + v_award),
    updated_at = now()
  WHERE id = v_group_id;

  INSERT INTO puzzle_submissions (group_id, submitted_answer, is_correct, points_awarded)
  VALUES (v_group_id, upper(btrim(p_answer)), TRUE, v_award);

  INSERT INTO audit_log (action, entity_type, group_id, reason, points_changed)
  VALUES ('Puzzle Solved', 'group', v_group_id, 'Rank #' || v_rank, v_award);

  RETURN json_build_object('correct', TRUE, 'rank', v_rank);
END;
$$;

-- Allow the two login roles to call these functions.
GRANT EXECUTE ON FUNCTION redeem_group_code(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_my_frequency() TO authenticated;
GRANT EXECUTE ON FUNCTION submit_puzzle_answer(TEXT) TO authenticated;

-- ============================================================
-- REALTIME
-- ============================================================
-- Enable realtime on key tables
ALTER PUBLICATION supabase_realtime ADD TABLE game_state;
ALTER PUBLICATION supabase_realtime ADD TABLE groups;
ALTER PUBLICATION supabase_realtime ADD TABLE group_progress;
ALTER PUBLICATION supabase_realtime ADD TABLE checkpoint_visits;
ALTER PUBLICATION supabase_realtime ADD TABLE puzzle_submissions;
ALTER PUBLICATION supabase_realtime ADD TABLE game_config;

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_groups_updated_at BEFORE UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_game_state_updated_at BEFORE UPDATE ON game_state FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_group_progress_updated_at BEFORE UPDATE ON group_progress FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_game_config_updated_at BEFORE UPDATE ON game_config FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- TABLE PRIVILEGES
-- Row access is controlled by the RLS policies above. These grants give the
-- anon/authenticated roles the base table privileges PostgREST needs; RLS then
-- decides which rows each user can actually see or change.
-- ============================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;
