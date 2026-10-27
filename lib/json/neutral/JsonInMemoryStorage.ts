import type { DeepReadonly, Simplify } from "@cutticat/types"
import { BasicInMemoryStorage } from "@/basic/neutral/BasicInMemoryStorage.js"
import { JsonSchemaStorage, type JsonSchemaStorageOptions } from "./JsonSchemaStorage.js"

/**
 * Options of {@link JsonInMemoryStorage}.
 *
 * Same fields as {@link JsonSchemaStorageOptions}, except `storage`.
 */
export type JsonInMemoryStorageOptions<ValueType = unknown> = Simplify<
  Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * In-memory JSON storage.
 *
 * Values are kept by reference. `toInternal` and `fromInternal` return the same value, so nothing
 * is serialized. A usable TTL is a timer started after the value is stored. `get` does not read the
 * deadline again. In Node.js the timer does not keep the process alive. The runtime clamps a delay
 * above 2^31−1 ms (about 24.8 days). A value that fails `schema` throws, and the stored value
 * stays.
 */
export class JsonInMemoryStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Constructor

  /**
   * @param options - Optional schema. Defaults to an empty object.
   * @returns New in-memory JSON storage.
   */
  constructor(options: Readonly<JsonInMemoryStorageOptions<ValueType>> = {}) {
    super({
      storage: new BasicInMemoryStorage<DeepReadonly<ValueType>, ValueType>({
        toInternal: value => value as ValueType,
        fromInternal: raw => raw,
      }),
      ...options,
    })
  }
}
