import type { Storage } from "./Storage.js"

/**
 * Empty storage: stores nothing, always returns undefined.
 * Useful for tests and mocks when a Storage is needed without a real backend.
 *
 * @template T - Type of stored values (ignored)
 *
 * @example
 * ```typescript
 * const storage = new NullStorage<string>()
 * await storage.set("key", "value") // no-op
 * assert.strictEqual(await storage.get("key"), undefined)
 * ```
 */
export class NullStorage<T = unknown> implements Storage<T> {
  /** No-op. */
  async set(_key: string, _value: T, _ttl?: number): Promise<void> {}

  /** Always returns undefined. */
  async get(_key: string): Promise<T | undefined> {
    return undefined
  }

  /** No-op. */
  async delete(_key: string): Promise<void> {}

  /** No-op. */
  async clear(): Promise<void> {}
}
