/**
 * JSON key-value storage interface with TTL support.
 *
 * @template T - Type of stored values (default `unknown`).
 */
export type JsonStorage<T = unknown> = {
  /**
   * Stores a value by key with optional time-to-live.
   *
   * @param key - Key to store under.
   * @param value - Value to store.
   * @param ttl - Time-to-live in milliseconds. When omitted, the value is stored indefinitely.
   */
  set(key: string, value: T, ttl?: number): Promise<void>

  /**
   * Gets a value by key.
   *
   * @param key - Key to retrieve.
   * @returns The value, or `undefined` when the key is missing or the TTL has expired.
   */
  get(key: string): Promise<T | undefined>

  /**
   * Deletes a value by key.
   *
   * @param key - Key to delete.
   */
  delete(key: string): Promise<void>

  /**
   * Clears the entire storage.
   */
  clear(): Promise<void>
}
