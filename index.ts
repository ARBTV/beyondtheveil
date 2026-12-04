// ============================================================
// The Light of Day — Type Definitions
// ============================================================

// --- User Roles ---
// Only TWO roles exist. Comms perform all staff + admin functions.
export type UserRole = 'participant' | 'comms'

// --- Game Phases ---
export type GamePhase = 'setup' | 'grace_period' | 'active' | 'paused' | 'ended'

// --- Day/Night Cycle ---
export type CycleStatus = 'day' | 'night'

// --- Checkpoint Types ---
export type CheckpointType = 'accurate' | 'trapped' | 'crossroads'

// --- Challenge Outcomes ---
export type ChallengeOutcome = 'success' | 'failure' | 'skipped'

// --- Group Stage ---
export type GroupStage = 'navigating' | 'hidden_location' | 'frequency' | 'puzzle' | 'completed'

// --- Profile (extends Supabase auth.users) ---
export interface Profile {
  id: string
  email: string
  role: UserRole
  display_name: string
  created_at: string
}

// --- Group ---
export interface Group {
  id: string
  group_number: number
  team_name: string
  access_code: string
  radio_code: string
  points: number
  current_stage: GroupStage
  checkpoints_completed: number
  distinct_staff_visited: string[] // staff IDs of distinct people visited
  hidden_location_found: boolean
  hidden_location_verified: boolean
  frequency_unlocked: boolean
  puzzle_unlocked: boolean
  radio_cracked: boolean
  radio_cracked_at: string | null
  puzzle_solved: boolean
  puzzle_solved_at: string | null
  puzzle_rank: number | null // 1, 2, or 3 for first three solvers
  is_active: boolean
  created_at: string
  updated_at: string
}

// --- Station / Checkpoint Personnel ---
// Physical positions on campus where a committee member is stationed.
// These are NOT login accounts (everyone logs in as Comms). They exist so
// routes can reference them and the "7 distinct checkpoints" rule works.
export interface Staff {
  id: string
  user_id: string | null
  role: string // station category label, e.g. 'comms'
  display_name: string
  staff_number: number
  location_name: string
  location_description: string
  is_active: boolean
  created_at: string
}

// --- Checkpoint ---
export interface Checkpoint {
  id: string
  name: string
  description: string
  location_hint: string
  staff_id: string | null
  checkpoint_type: CheckpointType
  is_active: boolean
  created_at: string
}

// --- Clue ---
export interface Clue {
  id: string
  title: string
  riddle_text: string
  riddle_image_url: string | null
  hint: string | null
  checkpoint_id: string
  created_at: string
}

// --- Route Step ---
export interface RouteStep {
  id: string
  route_id: string
  step_order: number
  checkpoint_id: string
  clue_id: string
  checkpoint_type: CheckpointType
  // For crossroads
  crossroads_option_a_checkpoint_id: string | null
  crossroads_option_b_checkpoint_id: string | null
  crossroads_correct_option: 'a' | 'b' | null
  // For trapped
  challenge_id: string | null
  trap_skip_cost: number  // default: 15
  trap_fail_penalty: number  // default: 10
  // Configurable outcomes
  wrong_choice_penalty: number  // for crossroads wrong choice
  created_at: string
}

// --- Route ---
export interface Route {
  id: string
  group_id: string
  name: string
  steps: RouteStep[]
  created_at: string
}

// --- Group Progress ---
export interface GroupProgress {
  id: string
  group_id: string
  current_step_index: number
  current_route_step_id: string | null
  status: 'waiting' | 'at_checkpoint' | 'challenge_pending' | 'completed'
  created_at: string
  updated_at: string
}

// --- Checkpoint Visit ---
export interface CheckpointVisit {
  id: string
  group_id: string
  checkpoint_id: string
  staff_id: string
  route_step_id: string
  verified_at: string
  outcome: 'correct' | 'trapped' | 'crossroads_correct' | 'crossroads_wrong'
  challenge_outcome: ChallengeOutcome | null
  points_changed: number
  notes: string | null
  created_at: string
}

// --- Challenge ---
export interface Challenge {
  id: string
  title: string
  description: string
  instructions: string
  time_limit_seconds: number | null
  created_at: string
}

// --- Game State (single row, global) ---
export interface GameState {
  id: string
  phase: GamePhase
  cycle_status: CycleStatus
  game_start_time: string | null
  game_end_time: string | null
  grace_period_end_time: string | null
  pause_time: string | null
  elapsed_before_pause: number // seconds elapsed before pause
  demo_mode: boolean
  created_at: string
  updated_at: string
}

// --- Game Config (key-value settings) ---
export interface GameConfig {
  id: string
  key: string
  value: string
  description: string
  updated_at: string
}

// --- Standard game config keys ---
export interface GameSettings {
  game_duration_minutes: number       // default: 90
  grace_period_minutes: number        // default: 10
  night_penalty_points: number        // default: 5
  crossroads_wrong_penalty: number    // default: 5
  trap_skip_cost: number              // default: 15
  trap_fail_penalty: number           // default: 10
  hidden_location_points: number      // default: 20
  final_puzzle_bonus: number          // default: 10
  max_puzzle_winners: number          // default: 3
  checkpoints_required: number        // default: 7
  min_score: number                   // default: 0 (no negatives)
  checkpoint_completion_points: number // default: 0
}

// --- Hidden Location ---
export interface HiddenLocation {
  id: string
  clue_text: string
  clue_image_url: string | null
  location_name: string
  created_at: string
}

// --- Frequency Assignment ---
export interface FrequencyAssignment {
  id: string
  group_id: string
  frequency_display: string    // e.g., "067 FM"
  frequency_value: number      // e.g., 67 (for the tuner)
  numerical_sequence: number[] // e.g., [26, 5, 18, 0, 19]
  correct_answer: string       // e.g., "ZEROS" (server-only, never sent to client)
  created_at: string
}

// --- Puzzle Submission ---
export interface PuzzleSubmission {
  id: string
  group_id: string
  submitted_answer: string
  is_correct: boolean
  submitted_at: string
  points_awarded: number
}

// --- Audit Log ---
export interface AuditLog {
  id: string
  action: string
  entity_type: string
  entity_id: string
  group_id: string | null
  staff_id: string | null
  admin_id: string | null // the acting Comms user id (who made the change)
  old_value: string | null
  new_value: string | null
  reason: string | null
  points_changed: number | null
  created_at: string
}

// --- Leaderboard Entry ---
export interface LeaderboardEntry {
  group_id: string
  group_number: number
  team_name: string
  points: number
  checkpoints_completed: number
  current_stage: GroupStage
  puzzle_solved: boolean
  puzzle_rank: number | null
  rank: number
}

// --- Activity Feed Item ---
export interface ActivityItem {
  id: string
  group_id: string
  message: string
  type: 'checkpoint' | 'penalty' | 'bonus' | 'night_catch' | 'puzzle' | 'hidden_location' | 'manual'
  points_changed: number
  created_at: string
}
