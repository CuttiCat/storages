import type { Storage } from "./Storage.js"

/**
 * Пустое хранилище: ничего не сохраняет, всегда возвращает undefined.
 * Полезно для тестов и моков, когда нужно подставить Storage без реального бэкенда.
 *
 * @template T - Тип хранимых значений (игнорируется)
 *
 * @example
 * ```typescript
 * const storage = new NullStorage<string>()
 * await storage.set("key", "value") // no-op
 * assert.strictEqual(await storage.get("key"), undefined)
 * ```
 */
export class NullStorage<T = unknown> implements Storage<T> {
  /** Ничего не делает. */
  async set(_key: string, _value: T, _ttl?: number): Promise<void> {}

  /** Всегда возвращает undefined. */
  async get(_key: string): Promise<T | undefined> {
    return undefined
  }

  /** Ничего не делает. */
  async delete(_key: string): Promise<void> {}

  /** Ничего не делает. */
  async clear(): Promise<void> {}
}
