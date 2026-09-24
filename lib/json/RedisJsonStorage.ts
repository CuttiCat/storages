import type { RedisClientType } from "redis"
import type { FullyUndefinable } from "@cutticat/types"
import { isUsableTtl } from "./utils/ttl.js"
import { SchemaJsonStorage, type SchemaJsonStorageOptions } from "./SchemaJsonStorage.js"

/** Options for creating RedisJsonStorage. */
export type RedisJsonStorageOptions<T = unknown> = {
  /** Redis client (`createClient` from the `redis` package). */
  client: RedisClientType
} & FullyUndefinable<{
  /**
   * Prefix prepended to every key, for example `app:cache:`.
   * Defaults to `""`, so `clear` matches every key.
   */
  prefix: string
}> &
  Omit<SchemaJsonStorageOptions<T>, "prepareRaw">

/**
 * Redis-based storage with TTL support.
 * Serializes values to JSON on write and deserializes on read.
 * Optionally validates via a Zod schema.
 * Uses a prefix for all keys. TTL is `SET` with `expiration` type `PX` (milliseconds).
 * `clear` runs `KEYS` for that prefix. The default prefix is empty, so `clear` matches every key.
 * Requires the `redis` peer dependency.
 *
 * @template T - Type of stored values (default `unknown`).
 *
 * @example
 * ```typescript
 * import { createClient } from "redis"
 * import { RedisJsonStorage } from "@cutticat/storages/node"
 *
 * const client = createClient({ url: "redis://localhost:6379" })
 * await client.connect()
 * const storage = new RedisJsonStorage({ client, prefix: "app:" })
 * await storage.set("key", { id: 1, name: "John" }, 60000)
 * ```
 */
export class RedisJsonStorage<T = unknown> extends SchemaJsonStorage<T> {
  // Fields

  /** Redis client used for commands. */
  private readonly _client: RedisClientType
  /** Prefix prepended to every key. */
  private readonly _prefix: string

  // Constructor

  /**
   * Creates a RedisJsonStorage instance.
   *
   * @param options - Redis client, key prefix, and optional schema checked on read.
   */
  constructor({ client, prefix = "", ...schemaOptions }: Readonly<RedisJsonStorageOptions<T>>) {
    super(schemaOptions)

    this._client = client
    this._prefix = prefix
  }

  // Methods

  /** @inheritdoc */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const stringValue = JSON.stringify(value)
    const fullKey = this._fullKey(key)

    if (isUsableTtl(ttl)) {
      await this._client.set(fullKey, stringValue, { expiration: { type: "PX", value: ttl } })
    } else {
      await this._client.set(fullKey, stringValue)
    }
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await this._client.del(this._fullKey(key))
  }

  /**
   * Deletes every key that starts with the storage prefix.
   * Uses `KEYS`, which walks the keyspace.
   */
  async clear(): Promise<void> {
    const pattern = `${this._prefix}*`
    const keys = await this._client.keys(pattern)

    if (keys.length > 0) await this._client.del(keys)
  }

  // - Protected

  /** @inheritdoc */
  protected async _getRaw(key: string): Promise<unknown> {
    return (await this._client.get(this._fullKey(key))) ?? undefined
  }

  // - Private

  /**
   * Prefixes a storage key.
   *
   * @param key - Storage key.
   * @returns The key with the storage prefix.
   */
  private _fullKey(key: string): string {
    return `${this._prefix}${key}`
  }
}
