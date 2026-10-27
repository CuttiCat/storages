/**
 * Compares two strings with `localeCompare`.
 *
 * @param left - First string.
 * @param right - Second string.
 * @returns A negative number, zero, or a positive number.
 */
export function byText(left: string, right: string): number {
  return left.localeCompare(right)
}
