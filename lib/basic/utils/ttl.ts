/**
 * Checks if a TTL is usable (not `undefined`, finite, and positive).
 *
 * @param ttl - TTL to check.
 * @returns `true` if the TTL is usable, `false` otherwise.
 */
export function isUsableTtl(ttl: number | undefined): ttl is number {
  return ttl != null && Number.isFinite(ttl) && ttl > 0
}

/**
 * Turns a TTL into an expiry instant.
 *
 * @param ttl - TTL in milliseconds. A missing, infinite, or non-positive TTL keeps the value.
 * @param now - Current time in milliseconds.
 * @returns The expiry instant, or `undefined` when the value is kept.
 */
export function expiresAtFromTtl(
  ttl: number | undefined,
  now: number = Date.now()
): number | undefined {
  return isUsableTtl(ttl) ? now + ttl : undefined
}

/**
 * Turns an expiry instant into a TTL.
 *
 * @param expiresAt - Expiry instant in milliseconds.
 * @param now - Current time in milliseconds.
 * @returns The TTL in milliseconds. Negative when the instant is already past.
 */
export function ttlFromExpiresAt(expiresAt: number, now: number = Date.now()): number {
  return expiresAt - now
}
