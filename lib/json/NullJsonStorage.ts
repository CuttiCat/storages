import type { JsonStorage } from "./JsonStorage.js"

/**
 * Empty storage: stores nothing, always returns undefined.
 * Useful for tests and mocks when a JsonStorage is needed without a real backend.
 *
 * @template T - Type of stored values (ignored).
 *
 * @example
 * ```typescript
 * const storage = new NullJsonStorage<string>()
 * await storage.set("key", "value") // no-op
 * assert.strictEqual(await storage.get("key"), undefined)
 * ```
 */
export class NullJsonStorage<T = unknown> implements JsonStorage<T> {
  // Methods

  /**
   * Always returns `undefined`.
   *
   * @param _key - Key to retrieve.
   * @returns `undefined`.
   */
  async get(_key: string): Promise<T | undefined> {
    return undefined
  }

  /**
   * Does nothing.
   *
   * @param _key - Key to store under.
   * @param _value - Value to store.
   * @param _ttl - Time-to-live in milliseconds. Ignored.
   */
  async set(_key: string, _value: T, _ttl?: number): Promise<void> {}

  /**
   * Does nothing.
   *
   * @param _key - Key to delete.
   */
  async delete(_key: string): Promise<void> {}

  /** Does nothing. */
  async clear(): Promise<void> {}
}
