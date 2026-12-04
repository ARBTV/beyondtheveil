/**
 * Validate a group access code format
 */
export function isValidAccessCode(code: string): boolean {
  return /^[A-Z0-9]{4,10}$/.test(code)
}

/**
 * Validate an email address (basic)
 */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/**
 * Ensure a numeric value is within range
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Check if a string is non-empty after trimming
 */
export function isNonEmpty(value: string): boolean {
  return value.trim().length > 0
}
