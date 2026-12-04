-- ============================================================
-- ACCESS CONTROL TESTS (Row Level Security)
-- ============================================================
-- These tests PROVE, at the database level, that:
--   (A) Group 1 cannot read Group 2's data.
--   (B) A participant cannot link themselves to another group.
--   (C) A Comms user can read every group.
--   (D) A participant cannot read the secret puzzle answer.
--
-- HOW TO RUN:
--   Paste this whole file into the Supabase SQL Editor and click "Run".
--   Every test uses ASSERT. If any assertion fails, the script stops with an
--   error telling you which check failed. If you see "ALL RLS TESTS PASSED"
--   at the end, your access control is working.
--
-- NOTE: This script creates two temporary auth users + two groups, runs the
--   checks, then cleans everything up. It does not touch your real game data.
-- ============================================================

DO $$
DECLARE
  u1 UUID := gen_random_uuid(); -- participant in Group A
  u2 UUID := gen_random_uuid(); -- participant in Group B
  uc UUID := gen_random_uuid(); -- comms user
  gA UUID;
  gB UUID;
  visible_count INT;
  secret TEXT;
BEGIN
  -- ----------------------------------------------------------
  -- SETUP: create two auth users + a comms user + two test groups
  -- (We insert into auth.users directly; the handle_new_user trigger
  --  creates matching profiles with role 'participant'.)
  -- ----------------------------------------------------------
  INSERT INTO auth.users (id, email) VALUES
    (u1, 'test_u1@example.com'),
    (u2, 'test_u2@example.com'),
    (uc, 'test_comms@example.com');

  UPDATE profiles SET role = 'comms' WHERE id = uc;

  INSERT INTO groups (group_number, team_name, access_code)
  VALUES (9001, 'TEST Group A', 'TEST-AAAA') RETURNING id INTO gA;
  INSERT INTO groups (group_number, team_name, access_code)
  VALUES (9002, 'TEST Group B', 'TEST-BBBB') RETURNING id INTO gB;

  INSERT INTO group_progress (group_id, current_step_index, status) VALUES (gA, 0, 'waiting');
  INSERT INTO group_progress (group_id, current_step_index, status) VALUES (gB, 0, 'waiting');

  INSERT INTO group_members (user_id, group_id) VALUES (u1, gA);
  INSERT INTO group_members (user_id, group_id) VALUES (u2, gB);

  INSERT INTO frequency_assignments (group_id, frequency_display, frequency_value, numerical_sequence, correct_answer)
  VALUES (gA, '001 FM', 1, ARRAY[26,5,18,0,19], 'ZEROS');

  -- ----------------------------------------------------------
  -- TEST A: Group A participant sees ONLY their own group
  -- ----------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, TRUE);
  PERFORM set_config('role', 'authenticated', TRUE);

  SELECT count(*) INTO visible_count FROM groups;
  ASSERT visible_count = 1, format('TEST A FAILED: Group A participant can see %s groups (expected 1)', visible_count);

  SELECT count(*) INTO visible_count FROM groups WHERE id = gB;
  ASSERT visible_count = 0, 'TEST A FAILED: Group A participant can see Group B!';

  RAISE NOTICE 'TEST A passed: a participant sees only their own group.';

  -- ----------------------------------------------------------
  -- TEST B: Group A participant cannot write themselves into Group B
  -- (Direct INSERT into group_members is blocked by RLS.)
  -- ----------------------------------------------------------
  BEGIN
    INSERT INTO group_members (user_id, group_id) VALUES (u1, gB);
    ASSERT FALSE, 'TEST B FAILED: participant was able to join another group directly!';
  EXCEPTION WHEN insufficient_privilege OR others THEN
    RAISE NOTICE 'TEST B passed: participant cannot insert themselves into another group.';
  END;

  -- ----------------------------------------------------------
  -- TEST C: participant cannot read the secret puzzle answer
  -- (frequency_assignments has NO participant SELECT policy.)
  -- ----------------------------------------------------------
  SELECT count(*) INTO visible_count FROM frequency_assignments;
  ASSERT visible_count = 0, 'TEST C FAILED: participant can read frequency_assignments (secret answers)!';
  RAISE NOTICE 'TEST C passed: participant cannot read secret puzzle answers.';

  -- ----------------------------------------------------------
  -- TEST D: Comms user can read ALL groups
  -- ----------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, TRUE);

  SELECT count(*) INTO visible_count FROM groups WHERE group_number IN (9001, 9002);
  ASSERT visible_count = 2, format('TEST D FAILED: Comms sees %s test groups (expected 2)', visible_count);
  RAISE NOTICE 'TEST D passed: Comms can read all groups.';

  -- ----------------------------------------------------------
  -- TEST E: Comms CAN read the secret answer (they manage puzzles)
  -- ----------------------------------------------------------
  SELECT correct_answer INTO secret FROM frequency_assignments WHERE group_id = gA;
  ASSERT secret = 'ZEROS', 'TEST E FAILED: Comms cannot read the puzzle answer they manage.';
  RAISE NOTICE 'TEST E passed: Comms can read puzzle answers.';

  -- ----------------------------------------------------------
  -- CLEANUP
  -- ----------------------------------------------------------
  PERFORM set_config('role', 'postgres', TRUE);
  PERFORM set_config('request.jwt.claims', NULL, TRUE);

  DELETE FROM frequency_assignments WHERE group_id IN (gA, gB);
  DELETE FROM group_members WHERE user_id IN (u1, u2);
  DELETE FROM group_progress WHERE group_id IN (gA, gB);
  DELETE FROM groups WHERE id IN (gA, gB);
  DELETE FROM auth.users WHERE id IN (u1, u2, uc);

  RAISE NOTICE '==============================';
  RAISE NOTICE 'ALL RLS TESTS PASSED';
  RAISE NOTICE '==============================';
END $$;
