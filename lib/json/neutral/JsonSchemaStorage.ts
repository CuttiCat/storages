import type { z } from "zod"
import type { DeepReadonly, FullyUndefinable, Simplify } from "@cutticat/types"
import {
  BasicProxyStorage,
  type BasicProxyStorageOptions,
} from "@/basic/neutral/BasicProxyStorage.js"
import type { JsonStorage, JsonStorageSetOptions } from "../JsonStorage.js"

/**
 * Options of {@link JsonSchemaStorage}.
 *
 * Same fields as {@link BasicProxyStorageOptions}, plus an optional schema.
 */
export type JsonSchemaStorageOptions<
  ValueType = unknown,
  SetOptionsType extends JsonStorageSetOptions = JsonStorageSetOptions,
> = Simplify<
  BasicProxyStorageOptions<DeepReadonly<ValueType>, ValueType, SetOptionsType> &
    FullyUndefinable<{
      /** Zod schema checked on read. A mismatch throws. */
      schema: z.ZodSchema<ValueType>
    }>
>

/**
 * Wraps a {@link JsonStorage} and checks an optional Zod schema on read.
 *
 * `get` parses with `schema`. `values` and `entries` read through `get`, so they parse too.
 * `set`, `delete`, `clear`, and `keys` go straight to the inner storage.
 */
export class JsonSchemaStorage<
    ValueType = unknown,
    SetOptionsType extends JsonStorageSetOptions = JsonStorageSetOptions,
  >
  extends BasicProxyStorage<DeepReadonly<ValueType>, ValueType, SetOptionsType>
  implements JsonStorage<ValueType, SetOptionsType>
{
  // Fields

  private readonly _schema: z.ZodSchema<ValueType> | undefined

  // Constructor

  /**
   * @param options - Inner storage and optional schema.
   * @returns New schema wrapper.
   */
  constructor({ storage, schema }: Readonly<JsonSchemaStorageOptions<ValueType, SetOptionsType>>) {
    super({ storage })
    this._schema = schema
  }

  // Methods

  /**
   * Returns the inner value.
   *
   * A missing key stays `undefined`. With `schema`, the parsed value is returned. A schema
   * failure throws, and the stored value stays.
   *
   * @param key - Storage key.
   * @returns The value, or `undefined` when the key is missing.
   * @throws When `schema` rejects the value.
   */
  override async get(key: string): Promise<ValueType | undefined> {
    const raw = await this._storage.get(key)
    if (raw === undefined) return undefined
    // ?? won't work if schema returns null/undefined
    return this._schema != null ? this._schema.parse(raw) : (raw as ValueType)
  }
}
