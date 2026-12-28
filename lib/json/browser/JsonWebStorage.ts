import type { DeepReadonly, FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicWebStorage, type BasicWebStorageOptions } from "#/basic/browser/BasicWebStorage.ts"
import { type BasicStorageEntry, BasicStorageEntrySchema } from "#/basic/utils/entries.ts"
import { JsonSchemaStorage, type JsonSchemaStorageOptions } from "../neutral/JsonSchemaStorage.ts"

/**
 * Options of {@link JsonWebStorage}.
 *
 * Keeps the browser fields of {@link BasicWebStorageOptions} except the codecs and `prefix`.
 * `prefix` defaults to {@link JsonWebStorage.defaultPrefix}. Schema fields come from
 * {@link JsonSchemaStorageOptions}, except `storage`.
 */
export type JsonWebStorageOptions<ValueType = unknown> = Simplify<
  Omit<
    BasicWebStorageOptions<ValueType>,
    "toInternal" | "fromInternal" | "serializeInternal" | "deserializeInternal" | "prefix"
  > &
    FullyUndefinable<{
      /**
       * Prepended to every key.
       *
       * Defaults to {@link JsonWebStorage.defaultPrefix}. An explicit empty prefix makes `clear`
       * wipe the whole storage.
       */
      prefix: string
    }> &
    Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * JSON values in a browser `Storage`.
 *
 * `toInternal` and `fromInternal` return the same value. The stored string is
 * `{ value, expiresAt }`. `clear` removes keys that start with `prefix`. `keys` lists that prefix
 * and drops an expired entry the same way `get` does, without checking `schema`. The default
 * prefix is `cutticat:storages:json-web:`. Invalid
 * JSON throws, and the stored string stays. A string without `value`, or with a non-number
 * `expiresAt`, throws, and the string stays. A value that fails `schema` throws, and the string
 * stays. An expired entry is deleted on read.
 */
export class JsonWebStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Static

  /**
   * Default key prefix.
   *
   * An explicit empty prefix makes `clear` wipe the whole storage.
   */
  static readonly defaultPrefix: string = BasicWebStorage.createDefaultPrefix("json-web")

  // Constructor

  /**
   * @param options - Storage, prefix, clock, and optional schema. Defaults to an empty object.
   * @returns New JSON browser storage.
   */
  constructor({
    webStorage,
    prefix = JsonWebStorage.defaultPrefix,
    now,
    ...schemaOptions
  }: Readonly<JsonWebStorageOptions<ValueType>> = {}) {
    super({
      storage: new BasicWebStorage<DeepReadonly<ValueType>, ValueType>({
        webStorage,
        prefix,
        now,
        toInternal: value => value as ValueType,
        fromInternal: raw => raw,
        serializeInternal: entry => JSON.stringify(entry),
        deserializeInternal: raw =>
          BasicStorageEntrySchema.parse(JSON.parse(raw)) as BasicStorageEntry<ValueType>,
      }),
      ...schemaOptions,
    })
  }
}
