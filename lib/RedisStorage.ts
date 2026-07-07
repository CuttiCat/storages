import type { z } from "zod"
import type { RedisClientType } from "redis"
import type { FullyUndefinable } from "@cutticat/types"
import type { Storage } from "./Storage.js"

/** Options for creating RedisStorage. */
export type RedisStorageOptions<T = unknown> = {
  /** Redis client (createClient from the redis package) */
  client: RedisClientType
  /** Prefix for all keys (e.g. "app:cache:") */
  prefix: string
} & FullyUndefinable<{
  /** Optional Zod schema for validation on read */
  schema: z.ZodSchema<T>
  /** When true, throw on parse/validation errors instead of returning undefined */
  throwOnParseError: boolean
}>

/**
 * Redis-based storage with TTL support.
 * Serializes values to JSON on write and deserializes on read.
 * Optionally validates via a Zod schema.
 * Uses a prefix for all keys and TTL via SETEX.
 * Requires the `redis` peer dependency.
 *
 * @template T - Type of stored values (default unknown)
 *
 * @example
 * ```typescript
 * import { createClient } from "redis"
 * import { RedisStorage } from "@cutticat/storages/node"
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
   * Creates a RedisStorage instance.
   *
   * @param options - Options with Redis client, prefix, and optional Zod schema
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

  /** Stores a value by key with optional TTL (in milliseconds). */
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

  /** Gets a value by key. */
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

  /** Deletes a value by key. */
  async delete(key: string): Promise<void> {
    const fullKey = `${this._prefix}${key}`
    await this._client.del(fullKey)
  }

  /** Clears all keys with the storage prefix. */
  async clear(): Promise<void> {
    const pattern = `${this._prefix}*`
    const keys = await this._client.keys(pattern)

    if (keys.length > 0) await this._client.del(keys)
  }
}
