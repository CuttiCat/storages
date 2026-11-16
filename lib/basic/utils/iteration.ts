import type { BasicStorage } from "../BasicStorage.ts"

/**
 * Yields stored values by reading each key.
 *
 * A key whose `get` returns `undefined` is skipped. That key is missing or expired.
 *
 * @param storage - Storage to read.
 * @returns Iterator of values.
 */
export async function* valuesFromKeys<InputType, OutputType = InputType>(
  storage: BasicStorage<InputType, OutputType>
): AsyncIterableIterator<OutputType> {
  for await (const key of storage.keys()) {
    const value = await storage.get(key)
    if (value !== undefined) yield value
  }
}

/**
 * Yields stored pairs by reading each key.
 *
 * A key whose `get` returns `undefined` is skipped. That key is missing or expired.
 *
 * @param storage - Storage to read.
 * @returns Iterator of key and value pairs.
 */
export async function* entriesFromKeys<InputType, OutputType = InputType>(
  storage: BasicStorage<InputType, OutputType>
): AsyncIterableIterator<[string, OutputType]> {
  for await (const key of storage.keys()) {
    const value = await storage.get(key)
    if (value !== undefined) yield [key, value]
  }
}
