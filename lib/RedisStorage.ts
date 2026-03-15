import type { z } from "zod"
import type { RedisClientType } from "redis"
import type { FullyUndefinable } from "@moontalk/types"
import type { Storage } from "./Storage.js"

/** Опции для создания RedisStorage. */
export type RedisStorageOptions<T = unknown> = {
  /** Redis-клиент (createClient из пакета redis) */
  client: RedisClientType
  /** Префикс для всех ключей (например, "app:cache:") */
  prefix: string
} & FullyUndefinable<{
  /** Опциональная Zod-схема для валидации при чтении */
  schema: z.ZodSchema<T>
  /** Если true, при ошибке парсинга/валидации выбрасывать ошибку вместо возврата undefined */
  throwOnParseError: boolean
}>

/**
 * Хранилище на основе Redis с поддержкой TTL.
 * Сериализует значения в JSON при записи, десериализует при чтении.
 * Опционально валидирует через Zod-схему.
 * Использует префикс для всех ключей и TTL через SETEX.
 * Требует peer dependency `redis`.
 *
 * @template T - Тип хранимых значений (по умолчанию unknown)
 *
 * @example
 * ```typescript
 * import { createClient } from "redis"
 * import { RedisStorage } from "@moontalk/storages/node"
 *
 * const client = createClient({ url: "redis://localhost:6379" })
 * await client.connect()
 * const storage = new RedisStorage({ client, prefix: "app:" })
 * await storage.set("key", { id: 1, name: "John" }, 60000)
 * ```
 */
export class RedisStorage<T = unknown> implements Storage<T> {
  // Fields

  private readonly _client: RedisClientType
  private readonly _prefix: string
  private readonly _schema: z.ZodSchema<T> | undefined
  private readonly _throwOnParseError: boolean

  // Constructor

  /**
   * Создаёт экземпляр RedisStorage.
   *
   * @param options - Опции с Redis-клиентом, префиксом и опциональной Zod-схемой
   */
  constructor({
    client,
    prefix,
    schema,
    throwOnParseError = false,
  }: Readonly<RedisStorageOptions<T>>) {
    this._client = client
    this._prefix = prefix
    this._schema = schema
    this._throwOnParseError = throwOnParseError
  }

  // Methods

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const stringValue = JSON.stringify(value)
    const fullKey = `${this._prefix}${key}`

    if (ttl != null && ttl !== Number.POSITIVE_INFINITY) {
      const ttlSeconds = Math.floor(ttl / 1_000)
      await this._client.setEx(fullKey, ttlSeconds, stringValue)
    } else {
      await this._client.set(fullKey, stringValue)
    }
  }

  /** Получает значение по ключу. */
  async get(key: string): Promise<T | undefined> {
    const fullKey = `${this._prefix}${key}`
    const stringValue = await this._client.get(fullKey)

    if (stringValue == null) return undefined

    try {
      const value = JSON.parse(stringValue)
      const parsedValue = this._schema?.parse(value) ?? (value as T)

      return parsedValue
    } catch (error) {
      if (this._throwOnParseError) throw error
      return undefined
    }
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
