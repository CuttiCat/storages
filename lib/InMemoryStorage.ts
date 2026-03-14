import type { Storage } from "./Storage.js"

/**
 * Хранилище в памяти с поддержкой TTL.
 * Использует Map для хранения данных и setTimeout для автоматического удаления по истечении TTL.
 * Работает как в браузере, так и в Node.js.
 */
export class InMemoryStorage implements Storage {
  // Fields

  private readonly _tokens: Map<string, string> = new Map()
  private readonly _deleters: Map<string, ReturnType<typeof setTimeout>> = new Map()

  // Methods

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
  async set(key: string, value: string, ttl?: number): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._tokens.set(key, value)

    if (ttl != null && ttl !== Number.POSITIVE_INFINITY) {
      const newDeleter = setTimeout(() => this._tokens.delete(key), ttl)
      this._deleters.set(key, newDeleter)
    } else {
      this._deleters.delete(key)
    }
  }

  /** Получает значение по ключу. */
  async get(key: string): Promise<string | undefined> {
    return this._tokens.get(key)
  }

  /** Удаляет значение по ключу. */
  async delete(key: string): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._tokens.delete(key)
    this._deleters.delete(key)
  }

  /** Очищает все значения из хранилища. */
  async clear(): Promise<void> {
    for (const deleter of this._deleters.values()) {
      clearTimeout(deleter)
    }
    this._tokens.clear()
    this._deleters.clear()
  }
}
