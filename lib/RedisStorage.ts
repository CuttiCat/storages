import type { RedisClientType } from "redis"
import type { Storage } from "./Storage.js"

/**
 * Опции для создания RedisStorage.
 *
 * @property client - Redis-клиент (createClient из пакета redis)
 * @property prefix - Префикс для всех ключей (например, "app:cache:")
 */
export type RedisStorageOptions = {
  client: RedisClientType
  prefix: string
}

/**
 * Хранилище на основе Redis с поддержкой TTL.
 * Использует префикс для всех ключей и автоматически устанавливает TTL через SETEX.
 * Требует peer dependency `redis`.
 *
 * @example
 * ```typescript
 * import { createClient } from "redis"
 * import { RedisStorage } from "@moontalk/storages/node"
 *
 * const client = createClient({ url: "redis://localhost:6379" })
 * await client.connect()
 * const storage = new RedisStorage({ client, prefix: "app:" })
 * await storage.set("key", "value", 60000)
 * ```
 */
export class RedisStorage implements Storage {
  // Fields

  private readonly _client: RedisClientType
  private readonly _prefix: string

  // Constructor

  /**
   * Создаёт экземпляр RedisStorage.
   *
   * @param options - Опции с Redis-клиентом и префиксом ключей
   */
  constructor(options: Readonly<RedisStorageOptions>) {
    this._client = options.client
    this._prefix = options.prefix
  }

  // Methods

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
  async set(key: string, value: string, ttl?: number): Promise<void> {
    const fullKey = `${this._prefix}${key}`

    if (ttl != null && ttl !== Number.POSITIVE_INFINITY) {
      await this._client.setEx(fullKey, Math.floor(ttl / 1_000), value)
    } else {
      await this._client.set(fullKey, value)
    }
  }

  /** Получает значение по ключу. */
  async get(key: string): Promise<string | undefined> {
    const fullKey = `${this._prefix}${key}`
    const value = await this._client.get(fullKey)
    return value ?? undefined
  }

  /** Удаляет значение по ключу. */
  async delete(key: string): Promise<void> {
    const fullKey = `${this._prefix}${key}`
    await this._client.del(fullKey)
  }

  /** Очищает все ключи с префиксом хранилища. */
  async clear(): Promise<void> {
    const pattern = `${this._prefix}*`
    const keys = await this._client.keys(pattern)

    if (keys.length > 0) await this._client.del(keys)
  }
}
