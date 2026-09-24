/**
 * Checks if a TTL is usable (not `undefined`, finite, and positive).
 *
 * @param ttl - TTL to check.
 * @returns `true` if the TTL is usable, `false` otherwise.
 */
export function isUsableTtl(ttl: number | undefined): ttl is number {
  return ttl != null && Number.isFinite(ttl) && ttl > 0
}
