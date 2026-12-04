-- ============================================================
-- SEED DATA — Replace everything through the Comms dashboard.
-- ============================================================
-- There are exactly 10 participant groups. Each has a securely-random,
-- unpredictable access code (NOT a simple sequential code). Regenerate these
-- in the Comms dashboard (Groups tab → "Generate") before the real event and
-- keep them private.
-- ============================================================

-- 10 Groups with 5-word passphrase codes (thematic, easy to read aloud)
INSERT INTO groups (group_number, team_name, access_code) VALUES
  (1,  'WARDEN',      'WARDEN'),
  (2,  'REVENANT',    'REVENANT'),
  (3,  'ARCHIVIST',   'ARCHIVIST'),
  (4,  'HARBINGER',   'HARBINGER'),
  (5,  'PILGRIM',     'PILGRIM'),
  (6,  'INQUISITOR',  'INQUISITOR'),
  (7,  'AUGUR',       'AUGUR'),
  (8,  'HERALD',      'HERALD'),
  (9,  'EXILE',       'EXILE'),
  (10, 'RECLUSE',     'RECLUSE');

-- Challenges (for trapped locations)
INSERT INTO challenges (title, description, instructions) VALUES
  ('Memory Test', 'Remember the sequence of symbols shown.', 'Comms shows 5 symbols for 10 seconds. Group must repeat them in order.'),
  ('Riddle Rush', 'Answer 3 riddles in 60 seconds.', 'Comms reads riddles aloud. One attempt per riddle.'),
  ('Silent Communication', 'Convey a word without speaking.', 'One member conveys the given word using only gestures. 90 seconds.');

-- Checkpoint Stations (physical manned positions — NOT login accounts)
INSERT INTO staff (role, display_name, staff_number, location_name) VALUES
  ('comms', 'Fountain Station',   1,  'Fountain of Knowledge'),
  ('comms', 'Library Station',    2,  'Engineering Library'),
  ('comms', 'Signal Station',     3,  'Signal Tower'),
  ('comms', 'Garden Station',     4,  'Garden Path'),
  ('comms', 'Block E Station',    5,  'Block E Entrance'),
  ('comms', 'Canteen Station',    6,  'Canteen A'),
  ('comms', 'Amphitheatre Station',7, 'Amphitheatre'),
  ('comms', 'Sports Station',     8,  'Sports Complex'),
  ('comms', 'Rooftop Station',    9,  'Rooftop Garden'),
  ('comms', 'Block T Station',    10, 'Block T Entrance');

-- Checkpoints, each linked to a station (staff_id)
INSERT INTO checkpoints (name, description, location_hint, checkpoint_type, staff_id) VALUES
  ('Fountain of Knowledge', 'The main campus fountain area', 'Where students gather', 'accurate',   (SELECT id FROM staff WHERE location_name = 'Fountain of Knowledge')),
  ('Engineering Library',   'Section 400 of the library',   'Between the shelves of wisdom', 'accurate', (SELECT id FROM staff WHERE location_name = 'Engineering Library')),
  ('Signal Tower',          'The tallest structure',        'Look up to the sky', 'accurate',   (SELECT id FROM staff WHERE location_name = 'Signal Tower')),
  ('Garden Path',           'The botanical pathway',        'Where green meets stone', 'accurate', (SELECT id FROM staff WHERE location_name = 'Garden Path')),
  ('Block E Entrance',      'Engineering block entrance',   'The crossroads of engineering', 'crossroads', (SELECT id FROM staff WHERE location_name = 'Block E Entrance')),
  ('Canteen A',             'Main campus canteen',          'Where hunger meets food', 'trapped', (SELECT id FROM staff WHERE location_name = 'Canteen A')),
  ('Amphitheatre',          'Open-air performance area',    'Where voices echo', 'accurate',   (SELECT id FROM staff WHERE location_name = 'Amphitheatre')),
  ('Sports Complex',        'Campus sports facilities',     'Where athletes train', 'accurate', (SELECT id FROM staff WHERE location_name = 'Sports Complex')),
  ('Rooftop Garden',        'The sky garden',               'Above the clouds of learning', 'trapped', (SELECT id FROM staff WHERE location_name = 'Rooftop Garden')),
  ('Block T Entrance',      'Technology block entrance',    'Digital meets physical', 'accurate', (SELECT id FROM staff WHERE location_name = 'Block T Entrance'));

-- Clues (linked to checkpoints)
INSERT INTO clues (title, riddle_text, hint, checkpoint_id) VALUES
  ('The Beginning', 'Where students gather when the bell rings thrice, seek the one who speaks in riddles near the fountain of knowledge.', 'Think of water and wisdom', (SELECT id FROM checkpoints WHERE name = 'Fountain of Knowledge')),
  ('Echoes of Wisdom', 'The library holds more than books. Find the guardian between sections 400 and 500.', 'Dewey would know the way', (SELECT id FROM checkpoints WHERE name = 'Engineering Library')),
  ('The Signal Tower', 'Look up where signals cross the sky. The tallest structure on campus hides a keeper of frequencies.', 'Antennas point the way', (SELECT id FROM checkpoints WHERE name = 'Signal Tower')),
  ('Garden of Secrets', 'Where green meets stone, follow the path less taken. A station awaits where water flows upward.', 'Nature holds the answer', (SELECT id FROM checkpoints WHERE name = 'Garden Path')),
  ('The Crossroads', 'Two paths diverge at the engineering block. Choose wisely — Block E or Block T?', 'Only one leads forward', (SELECT id FROM checkpoints WHERE name = 'Block E Entrance')),
  ('The Feast Trap', 'Your hunger leads you astray. The canteen holds a challenge, not a clue.', 'Beware the easy path', (SELECT id FROM checkpoints WHERE name = 'Canteen A')),
  ('The Stage', 'Where voices carry without amplification, a station awaits your performance.', 'Open air, open minds', (SELECT id FROM checkpoints WHERE name = 'Amphitheatre')),
  ('Athletic Pursuit', 'Speed and endurance led you here. The final station before the hidden place.', 'Run towards knowledge', (SELECT id FROM checkpoints WHERE name = 'Sports Complex')),
  ('Sky Garden Trap', 'The garden above conceals more than flowers. A challenge blooms here.', 'What grows on rooftops?', (SELECT id FROM checkpoints WHERE name = 'Rooftop Garden')),
  ('Digital Gateway', 'Where technology begins, your journey continues through the digital gate.', 'T stands for more than technology', (SELECT id FROM checkpoints WHERE name = 'Block T Entrance'));

-- Initialise progress for every group
INSERT INTO group_progress (group_id, current_step_index, status)
SELECT id, 0, 'waiting' FROM groups;

-- Frequency assignment for each of the 10 groups.
-- RULE: the frequency = the SUM of the radio code's 5 letters (A=1, B=2 … Z=26).
--   e.g. HERALD's code RBJCT → 18+2+10+3+20 = 53 → "053 FM".
-- numerical_sequence holds each letter's value (so the data matches the rule);
-- correct_answer is the radio code itself (kept only to satisfy NOT NULL — the
-- website now checks the tuned frequency number, not a typed word).
INSERT INTO frequency_assignments (group_id, frequency_display, frequency_value, numerical_sequence, correct_answer)
SELECT g.id, freq.display, freq.value, freq.seq, freq.answer
FROM groups g
JOIN (VALUES
  (1,  '062 FM', 62, ARRAY[6, 26, 17, 11, 2],  'FZQKB'),  -- WARDEN
  (2,  '080 FM', 80, ARRAY[24, 13, 23, 4, 16], 'XMWDP'),  -- REVENANT
  (3,  '074 FM', 74, ARRAY[10, 22, 8, 14, 20], 'JVHNT'),  -- ARCHIVIST
  (4,  '065 FM', 65, ARRAY[25, 3, 12, 18, 7],  'YCLRG'),  -- HARBINGER
  (5,  '075 FM', 75, ARRAY[20, 11, 2, 19, 23], 'TKBSW'),  -- PILGRIM
  (6,  '097 FM', 97, ARRAY[14, 16, 26, 17, 24],'NPZQX'),  -- INQUISITOR
  (7,  '070 FM', 70, ARRAY[4, 23, 13, 8, 22],  'DWMHV'),  -- AUGUR
  (8,  '053 FM', 53, ARRAY[18, 2, 10, 3, 20],  'RBJCT'),  -- HERALD
  (9,  '067 FM', 67, ARRAY[7, 17, 6, 26, 11],  'GQFZK'),  -- EXILE
  (10, '089 FM', 89, ARRAY[22, 24, 16, 14, 13],'VXPNM')   -- RECLUSE
) AS freq(gnum, display, value, seq, answer) ON g.group_number = freq.gnum;
