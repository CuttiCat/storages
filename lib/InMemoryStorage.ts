import type { Storage } from "./Storage.js"

/**
 * In-memory storage with TTL support.
 * Uses a Map for data and setTimeout for automatic removal when TTL expires.
 * Works in both the browser and Node.js.
 *
 * @template T - Type of stored values (default unknown)
 *
 * @example
 * ```typescript
 * const storage = new InMemoryStorage<string>()
 * await storage.set("key", "value", 60000)
 * const value = await storage.get("key")
 * ```
 */
export class InMemoryStorage<T = unknown> implements Storage<T> {
  // Fields

  private readonly _values: Map<string, T> = new Map()
  private readonly _deleters: Map<string, ReturnType<typeof setTimeout>> = new Map()

  // Methods

  /** Stores a value by key with optional TTL (in milliseconds). */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.set(key, value)

    if (ttl != null && ttl !== Number.POSITIVE_INFINITY) {
      const newDeleter = setTimeout(() => this._values.delete(key), ttl)
      this._deleters.set(key, newDeleter)
    } else {
      this._deleters.delete(key)
    }
  }

  /** Gets a value by key. */
  async get(key: string): Promise<T | undefined> {
    return this._values.get(key)
  }

  /** Deletes a value by key. */
  async delete(key: string): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.delete(key)
    this._deleters.delete(key)
  }

  /** Clears all values from the storage. */
  async clear(): Promise<void> {
    for (const deleter of this._deleters.values()) clearTimeout(deleter)
    this._values.clear()
    this._deleters.clear()
  }
}
