import type { DeepReadonly, FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicRedisStorage, type BasicRedisStorageOptions } from "#/basic/node/BasicRedisStorage.ts"
import { JsonSchemaStorage, type JsonSchemaStorageOptions } from "../neutral/JsonSchemaStorage.ts"

/**
 * Options of {@link JsonRedisStorage}.
 *
 * Keeps the Redis fields of {@link BasicRedisStorageOptions} except the codecs and `prefix`.
 * `prefix` defaults to {@link JsonRedisStorage.defaultPrefix}. Schema fields come from
 * {@link JsonSchemaStorageOptions}, except `storage`.
 */
export type JsonRedisStorageOptions<ValueType = unknown> = Simplify<
  Omit<
    BasicRedisStorageOptions<ValueType>,
    "toInternal" | "fromInternal" | "serializeInternal" | "deserializeInternal" | "prefix"
  > &
    FullyUndefinable<{
      /**
       * Prepended to every key.
       *
       * Defaults to {@link JsonRedisStorage.defaultPrefix}. An explicit empty prefix makes `clear`
       * match every key. `*`, `?`, `[`, and `\` in the prefix match as those characters.
       */
      prefix: string
    }> &
    Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * JSON strings in Redis.
 *
 * A usable TTL is `SET` with `expiration` type `PX`. `clear` scans the prefix and deletes the
 * matches. The default prefix is `cutticat:storages:json-redis:`. A value that is not
 * JSON throws, and the key stays. A value that fails `schema` throws, and the key stays.
 */
export class JsonRedisStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Static

  /**
   * Default key prefix.
   *
   * An explicit empty prefix makes `clear` match every key.
   */
  static readonly defaultPrefix: string = BasicRedisStorage.createDefaultPrefix("json-redis")

  // Constructor

  /**
   * @param options - Client, prefix, and optional schema.
   * @returns New JSON Redis storage.
   */
  constructor({
    client,
    prefix = JsonRedisStorage.defaultPrefix,
    ...schemaOptions
  }: Readonly<JsonRedisStorageOptions<ValueType>>) {
    super({
      storage: new BasicRedisStorage<DeepReadonly<ValueType>, ValueType>({
        client,
        prefix,
        toInternal: value => value as ValueType,
        fromInternal: value => value,
        serializeInternal: value => JSON.stringify(value),
        deserializeInternal: raw => JSON.parse(raw.toString()) as ValueType,
      }),
      ...schemaOptions,
    })
  }
}
