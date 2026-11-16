import type { DeepReadonly } from "@cutticat/types"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.ts"

/** Storage that keeps nothing. Every read is `undefined`. */
export class BasicNullStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  /**
   * Always returns `undefined`.
   *
   * @param _key - Storage key. Ignored.
   * @returns `undefined`.
   */
  async get(_key: string): Promise<OutputType | undefined> {
    return undefined
  }

  /**
   * Does nothing.
   *
   * @param _key - Storage key. Ignored.
   * @param _value - Value to store. Ignored.
   * @param _options - Settings passed to `set`. Ignored.
   * @returns Promise that resolves immediately.
   */
  async set(
    _key: string,
    _value: InputType,
    _options?: DeepReadonly<SetOptionsType>
  ): Promise<void> {}

  /**
   * Does nothing.
   *
   * @param _key - Storage key. Ignored.
   * @returns Promise that resolves immediately.
   */
  async delete(_key: string): Promise<void> {}

  /**
   * Does nothing.
   *
   * @returns Promise that resolves immediately.
   */
  async clear(): Promise<void> {}

  /**
   * Yields nothing.
   *
   * @returns Empty iterator.
   */
  async *keys(): AsyncIterableIterator<string> {}

  /**
   * Yields nothing.
   *
   * @returns Empty iterator.
   */
  async *values(): AsyncIterableIterator<OutputType> {}

  /**
   * Yields nothing.
   *
   * @returns Empty iterator.
   */
  async *entries(): AsyncIterableIterator<[string, OutputType]> {}
}
