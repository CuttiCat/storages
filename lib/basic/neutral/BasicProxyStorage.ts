import type { DeepReadonly } from "@cutticat/types"
import { entriesFromKeys, valuesFromKeys } from "../utils/iteration.ts"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.ts"

/** Options of {@link BasicProxyStorage}. */
export type BasicProxyStorageOptions<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /** Inner storage that receives every call. */
  storage: BasicStorage<InputType, OutputType, SetOptionsType>
}

/**
 * Forwards {@link BasicStorage} calls to another storage.
 *
 * A subclass overrides a method when that call should change. `get`, `set`, `delete`, `clear`,
 * and `keys` go to the inner storage. `values` and `entries` read through this class's `get`.
 */
export class BasicProxyStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Fields

  /** Inner storage that receives every call. */
  protected readonly _storage: BasicStorage<InputType, OutputType, SetOptionsType>

  // Constructor

  /**
   * @param options - Inner storage.
   * @returns New proxy storage.
   */
  constructor({
    storage,
  }: Readonly<BasicProxyStorageOptions<InputType, OutputType, SetOptionsType>>) {
    this._storage = storage
  }

  // Methods

  /**
   * Forwards the call to the inner storage.
   *
   * @param key - Storage key.
   * @returns The value from the inner storage, or `undefined` when the key is missing.
   */
  get(key: string): Promise<OutputType | undefined> {
    return this._storage.get(key)
  }

  /**
   * Forwards the call to the inner storage.
   *
   * @param key - Storage key.
   * @param value - Value to store.
   * @param options - Settings passed to `set`. `undefined` when that argument is omitted.
   * @returns Promise from the inner storage.
   */
  set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void> {
    return this._storage.set(key, value, options)
  }

  /**
   * Forwards the call to the inner storage.
   *
   * @param key - Storage key.
   * @returns Promise from the inner storage.
   */
  delete(key: string): Promise<void> {
    return this._storage.delete(key)
  }

  /**
   * Forwards the call to the inner storage.
   *
   * @returns Promise from the inner storage.
   */
  clear(): Promise<void> {
    return this._storage.clear()
  }

  /**
   * Forwards the call to the inner storage.
   *
   * @returns Iterator from the inner storage.
   */
  keys(): AsyncIterableIterator<string> {
    return this._storage.keys()
  }

  /**
   * Reads each key through this class's `get`.
   *
   * @returns Iterator of values.
   */
  values(): AsyncIterableIterator<OutputType> {
    return valuesFromKeys(this)
  }

  /**
   * Reads each key through this class's `get`.
   *
   * @returns Iterator of key and value pairs.
   */
  entries(): AsyncIterableIterator<[string, OutputType]> {
    return entriesFromKeys(this)
  }
}
