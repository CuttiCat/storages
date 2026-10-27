import type { DeepReadonly, FullyUndefinable } from "@cutticat/types"

/** Options of {@link BasicStorage.set}. */
export type BasicStorageSetOptions = FullyUndefinable<{
  /**
   * Time to live in milliseconds.
   *
   * Omit it, or pass `Infinity`, to keep the value.
   */
  ttl: number
}>

/**
 * Key-value storage.
 *
 * `set` stores `InputType`. `get`, `values`, and `entries` return `OutputType`. The two types match
 * unless the backend decodes a stored value into another type. `SetOptionsType` always accepts
 * `ttl`. A backend widens it when `set` needs more fields.
 */
export type BasicStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /**
   * Returns the value stored under `key`.
   *
   * @param key - Storage key.
   * @returns The value, or `undefined` when the key is missing.
   */
  get(key: string): Promise<OutputType | undefined>

  /**
   * Stores `value` under `key`.
   *
   * @param key - Storage key.
   * @param value - Value to store.
   * @param options - Optional settings. `ttl` is milliseconds.
   * @returns Promise that resolves when the write finishes.
   */
  set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void>

  /**
   * Removes one key. A missing key is not an error.
   *
   * @param key - Storage key.
   * @returns Promise that resolves when the delete finishes.
   */
  delete(key: string): Promise<void>

  /**
   * Removes every key this storage owns.
   *
   * @returns Promise that resolves when the clear finishes.
   */
  clear(): Promise<void>

  /**
   * Yields the keys this storage owns.
   *
   * Order is undefined. A backend may still list a key after its TTL.
   *
   * @returns Iterator of keys.
   */
  keys(): AsyncIterableIterator<string>

  /**
   * Yields the stored values.
   *
   * Order is undefined. A key is omitted when `get` returns `undefined`.
   *
   * @returns Iterator of values.
   */
  values(): AsyncIterableIterator<OutputType>

  /**
   * Yields the stored pairs.
   *
   * Order is undefined. A key is omitted when `get` returns `undefined`.
   *
   * @returns Iterator of key and value pairs.
   */
  entries(): AsyncIterableIterator<[string, OutputType]>
}
