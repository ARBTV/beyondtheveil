import type { GameSettings } from '@/types'

/**
 * Apply a point change respecting the minimum-score floor.
 * Returns the actual change that should be applied (may be clamped).
 */
export function clampPointChange(
  currentPoints: number,
  change: number,
  settings: GameSettings,
): number {
  const newPoints = currentPoints + change
  if (newPoints < settings.min_score) {
    // Clamp: only deduct enough to reach the floor
    return settings.min_score - currentPoints
  }
  return change
}

/**
 * Calculate points for a checkpoint visit outcome.
 */
export function getCheckpointPoints(
  outcome: string,
  challengeOutcome: string | null,
  settings: GameSettings,
  routeStep?: { trap_skip_cost: number; trap_fail_penalty: number; wrong_choice_penalty: number },
): number {
  switch (outcome) {
    case 'correct':
      return settings.checkpoint_completion_points

    case 'trapped':
      if (challengeOutcome === 'skipped') {
        return -(routeStep?.trap_skip_cost ?? settings.trap_skip_cost)
      }
      if (challengeOutcome === 'failure') {
        return -(routeStep?.trap_fail_penalty ?? settings.trap_fail_penalty)
      }
      // success: no penalty
      return 0

    case 'crossroads_wrong':
      return -(routeStep?.wrong_choice_penalty ?? settings.crossroads_wrong_penalty)

    case 'crossroads_correct':
      return settings.checkpoint_completion_points

    default:
      return 0
  }
}

/**
 * Calculate the puzzle bonus based on rank.
 */
export function getPuzzleBonus(rank: number, settings: GameSettings): number {
  if (rank >= 1 && rank <= settings.max_puzzle_winners) {
    return settings.final_puzzle_bonus
  }
  return 0
}
