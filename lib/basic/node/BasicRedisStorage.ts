import { RESP_TYPES, type RedisArgument, type RedisClientType } from "redis"
import type { DeepReadonly, MaybePromise } from "@cutticat/types"
import { entriesFromKeys, valuesFromKeys } from "../utils/iteration.ts"
import { isUsableTtl } from "../utils/ttl.ts"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.ts"

/** Options of {@link BasicRedisStorage}. */
export type BasicRedisStorageOptions<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType = InputInternalType,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /** Connected Redis client. */
  client: RedisClientType
  /** Turns a written value into the stored form. */
  toInternal: BasicRedisStorageToInternal<InputType, InputInternalType, SetOptionsType>
  /** Turns the stored form into a read value. */
  fromInternal: BasicRedisStorageFromInternal<OutputInternalType, OutputType>
  /** Writes one stored form as a Redis string or buffer. */
  serializeInternal: BasicRedisStorageSerializeInternal<InputInternalType>
  /** Reads one stored form from a Redis string or buffer. */
  deserializeInternal: BasicRedisStorageDeserializeInternal<OutputInternalType>
  /**
   * Prepended to every key.
   *
   * An explicit empty prefix makes `clear` match every key. `*`, `?`, `[`, and `\` in the prefix
   * match as those characters.
   */
  prefix: string
}

/**
 * Turns a written value into the stored form.
 *
 * @param value - Value passed to `set`.
 * @param options - Settings passed to `set`. `undefined` when that argument is omitted. `ttl` is
 * milliseconds.
 * @returns Stored form, or a promise of it.
 */
export type BasicRedisStorageToInternal<
  InputType = unknown,
  InternalType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = (value: InputType, options?: DeepReadonly<SetOptionsType>) => MaybePromise<InternalType>

/**
 * Turns the stored form into a read value.
 *
 * @param raw - Stored form produced by `deserializeInternal`.
 * @returns Read value, or a promise of it.
 */
export type BasicRedisStorageFromInternal<InternalType = unknown, OutputType = unknown> = (
  raw: InternalType
) => MaybePromise<OutputType>

/**
 * Turns a stored form into a Redis payload.
 *
 * @param value - Stored form produced by `toInternal`.
 * @returns String or buffer passed to `SET`, or a promise of it.
 */
export type BasicRedisStorageSerializeInternal<InternalType = unknown> = (
  value: InternalType
) => MaybePromise<RedisArgument>

/**
 * Turns a Redis payload into a stored form.
 *
 * A missing key never reaches this callback. `raw` is the buffer from `GET`.
 *
 * @param raw - String or buffer returned by `GET`.
 * @returns Stored form, or a promise of it.
 */
export type BasicRedisStorageDeserializeInternal<InternalType = unknown> = (
  raw: RedisArgument
) => MaybePromise<InternalType>

/**
 * Key-value storage in Redis.
 *
 * `toInternal` and `fromInternal` may return a promise. `toInternal` receives the options passed to
 * `set`, or `undefined` when that argument is omitted. `serializeInternal` and
 * `deserializeInternal` choose the Redis string. `GET` is read as a buffer, so those bytes are
 * not decoded as text.
 * A usable TTL is `SET` with `expiration` type `PX` after the payload is ready. `clear` and `keys`
 * run `SCAN` for the prefix on the client passed in. `*`, `?`, `[`, and `\` in the prefix match as
 * those characters. `keys` does not read values: Redis drops an expired key itself. A decode error
 * throws, and the key stays.
 */
export class BasicRedisStorage<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType = InputInternalType,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Static

  /**
   * Builds a key prefix.
   *
   * The prefix is `cutticat:storages:<name>:`, including the trailing colon.
   *
   * @param name - Segment after `cutticat:storages:`.
   * @returns Prefix.
   */
  static createDefaultPrefix(name: string): string {
    return `cutticat:storages:${name}:`
  }

  // Fields

  /** Connected Redis client. */
  protected readonly _client: RedisClientType

  /** Turns a written value into the stored form. */
  protected readonly _toInternal: BasicRedisStorageToInternal<
    InputType,
    InputInternalType,
    SetOptionsType
  >

  /** Turns the stored form into a read value. */
  protected readonly _fromInternal: BasicRedisStorageFromInternal<OutputInternalType, OutputType>

  /** Writes one stored form as a Redis string or buffer. */
  protected readonly _serializeInternal: BasicRedisStorageSerializeInternal<InputInternalType>

  /** Reads one stored form from a Redis string or buffer. */
  protected readonly _deserializeInternal: BasicRedisStorageDeserializeInternal<OutputInternalType>

  /** Prepended to every key. */
  protected readonly _prefix: string

  /** Client view that returns `GET` as a buffer. */
  protected readonly _bytes: Pick<RedisClientType, "get">

  // Constructor

  /**
   * @param options - Client, codecs, and prefix.
   * @returns New Redis storage.
   */
  constructor({
    client,
    toInternal,
    fromInternal,
    serializeInternal,
    deserializeInternal,
    prefix,
  }: Readonly<
    BasicRedisStorageOptions<
      InputType,
      InputInternalType,
      OutputInternalType,
      OutputType,
      SetOptionsType
    >
  >) {
    this._client = client
    this._toInternal = toInternal
    this._fromInternal = fromInternal
    this._serializeInternal = serializeInternal
    this._deserializeInternal = deserializeInternal
    this._prefix = prefix
    this._bytes = client.withTypeMapping({
      [RESP_TYPES.BLOB_STRING]: Buffer,
    })
  }

  // Methods

  // - Public

  /** @inheritdoc */
  async get(key: string): Promise<OutputType | undefined> {
    const internal = await this._getInternal(key)
    return internal !== undefined ? await this._fromInternal(internal) : undefined
  }

  /** @inheritdoc */
  async set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void> {
    const internal = await this._toInternal(value, options)
    const payload = await this._serializeInternal(internal)
    const fullKey = this._fullKey(key)
    const ttl = options?.ttl

    if (isUsableTtl(ttl)) {
      await this._client.set(fullKey, payload, { expiration: { type: "PX", value: ttl } })
    } else {
      await this._client.set(fullKey, payload)
    }
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await this._client.del(this._fullKey(key))
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    const batch: string[] = []

    for await (const fullKey of this._scanFullKeys()) {
      batch.push(fullKey)
      if (batch.length < 100) continue

      await this._client.del(batch)
      batch.length = 0
    }

    if (batch.length > 0) await this._client.del(batch)
  }

  /** @inheritdoc */
  async *keys(): AsyncIterableIterator<string> {
    for await (const fullKey of this._scanFullKeys()) yield fullKey.slice(this._prefix.length)
  }

  /** @inheritdoc */
  values(): AsyncIterableIterator<OutputType> {
    return valuesFromKeys(this)
  }

  /** @inheritdoc */
  entries(): AsyncIterableIterator<[string, OutputType]> {
    return entriesFromKeys(this)
  }

  // - Protected

  /**
   * Returns the stored form for `key`.
   *
   * A missing key is `undefined`. A decode error throws, and the key stays.
   *
   * @param key - Storage key.
   * @returns Stored form, or `undefined` when the key is missing.
   */
  protected async _getInternal(key: string): Promise<OutputInternalType | undefined> {
    const raw = await this._bytes.get(this._fullKey(key))
    if (raw == null) return undefined
    return this._deserializeInternal(raw)
  }

  /**
   * Returns the key stored in Redis.
   *
   * @param key - Storage key.
   * @returns Key with the prefix.
   */
  protected _fullKey(key: string): string {
    return `${this._prefix}${key}`
  }

  // - Private

  /**
   * Yields stored keys that start with the prefix.
   *
   * `SCAN` walks the keyspace in steps. `MATCH` is not an index. Characters that are special in
   * `MATCH` are escaped in the prefix. The trailing `*` still matches the rest of the key.
   *
   * @returns Iterator of Redis keys, including the prefix.
   */
  private async *_scanFullKeys(): AsyncIterableIterator<string> {
    for await (const batch of this._client.scanIterator({
      MATCH: `${this._prefix.replaceAll(/[\\*?[]/g, "\\$&")}*`,
      COUNT: 100,
    }))
      yield* batch
  }
}
