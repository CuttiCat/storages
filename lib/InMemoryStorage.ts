import type { Storage } from "./Storage.js"

/**
 * Хранилище в памяти с поддержкой TTL.
 * Использует Map для хранения данных и setTimeout для автоматического удаления по истечении TTL.
 * Работает как в браузере, так и в Node.js.
 *
 * @template T - Тип хранимых значений (по умолчанию unknown)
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

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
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

  /** Получает значение по ключу. */
  async get(key: string): Promise<T | undefined> {
    return this._values.get(key)
  }

  /** Удаляет значение по ключу. */
  async delete(key: string): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.delete(key)
    this._deleters.delete(key)
  }

  /** Очищает все значения из хранилища. */
  async clear(): Promise<void> {
    for (const deleter of this._deleters.values()) clearTimeout(deleter)
    this._values.clear()
    this._deleters.clear()
  }
}
