-- ============================================================
-- The Light of Day — Migration 003: radio_cracked flag
-- ============================================================
-- Adds a persistent flag so groups that have entered their correct
-- radio code are remembered across sessions. Comms can see which
-- groups have cracked their code, and the game reset clears the flag.
-- ============================================================

-- 1. Add the column (idempotent: safe to run more than once)
ALTER TABLE groups
  ADD COLUMN IF NOT EXISTS radio_cracked BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. SECURITY DEFINER function so participants can set their OWN flag
--    without needing a broad UPDATE policy on the groups table.
--    The function verifies the supplied code matches the group's radio_code
--    before marking it. Returns TRUE if cracked (now or previously), FALSE
--    if the code is wrong.
CREATE OR REPLACE FUNCTION crack_radio_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id  UUID   := get_user_group_id();
  v_expected  TEXT;
  v_already   BOOLEAN;
BEGIN
  IF v_group_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT radio_code, radio_cracked
  INTO v_expected, v_already
  FROM groups
  WHERE id = v_group_id;

  -- Already cracked — just confirm success
  IF v_already THEN
    RETURN TRUE;
  END IF;

  -- Wrong code
  IF upper(btrim(p_code)) <> upper(btrim(v_expected)) THEN
    RETURN FALSE;
  END IF;

  -- Correct — persist the flag
  UPDATE groups
  SET radio_cracked = TRUE,
      updated_at    = now()
  WHERE id = v_group_id;

  INSERT INTO audit_log (action, entity_type, group_id, reason)
  VALUES ('Radio Code Cracked', 'group', v_group_id, 'Group entered correct radio code');

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION crack_radio_code(TEXT) TO authenticated;
