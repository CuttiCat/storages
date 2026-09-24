import { isUsableTtl } from "./utils/ttl.js"
import { SchemaJsonStorage, type SchemaJsonStorageOptions } from "./SchemaJsonStorage.js"

/** Options of {@link InMemoryJsonStorage}. */
export type InMemoryJsonStorageOptions<T = unknown> = Omit<
  SchemaJsonStorageOptions<T>,
  "prepareRaw"
>

/**
 * In-memory storage with TTL support.
 * Uses a Map for data and setTimeout for automatic removal when TTL expires.
 * `get` does not check the deadline itself. The runtime clamps a delay above 2^31−1 ms,
 * about 24.8 days, so a longer TTL can expire immediately.
 * Values are stored as-is. An optional Zod schema runs on read.
 * Works in both the browser and Node.js.
 *
 * @template T - Type of stored values (default `unknown`).
 *
 * @example
 * ```typescript
 * const storage = new InMemoryJsonStorage<string>()
 * await storage.set("key", "value", 60000)
 * const value = await storage.get("key")
 * ```
 */
export class InMemoryJsonStorage<T = unknown> extends SchemaJsonStorage<T> {
  // Fields

  /** Values stored by key. */
  private readonly _values: Map<string, T> = new Map()
  /** Timeouts that remove a value when its TTL elapses. */
  private readonly _deleters: Map<string, ReturnType<typeof setTimeout>> = new Map()

  // Constructor

  /**
   * Creates an in-memory storage.
   *
   * @param options - Schema checked on read. When omitted, values are returned as stored.
   */
  constructor(options: Readonly<InMemoryJsonStorageOptions<T>> = {}) {
    super({ ...options, prepareRaw: raw => raw })
  }

  // Methods

  /** @inheritdoc */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.set(key, value)

    if (isUsableTtl(ttl)) {
      const newDeleter = setTimeout(() => {
        if (this._deleters.get(key) !== newDeleter) return

        this._values.delete(key)
        this._deleters.delete(key)
      }, ttl)
      this._deleters.set(key, newDeleter)
    } else {
      this._deleters.delete(key)
    }
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.delete(key)
    this._deleters.delete(key)
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    for (const deleter of this._deleters.values()) clearTimeout(deleter)
    this._values.clear()
    this._deleters.clear()
  }

  // - Protected

  /** @inheritdoc */
  protected async _getRaw(key: string): Promise<unknown> {
    return this._values.get(key)
  }
}
