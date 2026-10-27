import type { DeepReadonly } from "@cutticat/types"
import type { BasicStorage, BasicStorageSetOptions } from "@/basic/BasicStorage.js"

/** Options of {@link JsonStorage.set}. Same fields as {@link BasicStorageSetOptions}. */
export type JsonStorageSetOptions = BasicStorageSetOptions

/**
 * JSON key-value storage.
 *
 * Same methods as {@link BasicStorage}. Read and write use one type. `set` takes an options
 * object. A missing `ttl` and `Infinity` keep the value.
 */
export type JsonStorage<
  ValueType = unknown,
  SetOptionsType extends JsonStorageSetOptions = JsonStorageSetOptions,
> = BasicStorage<DeepReadonly<ValueType>, ValueType, SetOptionsType>
