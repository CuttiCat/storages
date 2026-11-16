import type { BasicStorage } from "#/basic/BasicStorage.ts"

/**
 * Collects `storage.keys()` into an array.
 *
 * @param storage - Storage to read.
 * @returns Keys in iteration order.
 */
export function collectKeys(
  storage: Pick<BasicStorage<unknown, unknown>, "keys">
): Promise<string[]> {
  return Array.fromAsync(storage.keys())
}

/**
 * Collects `storage.values()` into an array.
 *
 * @param storage - Storage to read.
 * @returns Values in iteration order.
 */
export function collectValues<OutputType>(
  storage: Pick<BasicStorage<unknown, OutputType>, "values">
): Promise<OutputType[]> {
  return Array.fromAsync(storage.values())
}

/**
 * Collects `storage.entries()` into an array.
 *
 * @param storage - Storage to read.
 * @returns Pairs in iteration order.
 */
export function collectEntries<OutputType>(
  storage: Pick<BasicStorage<unknown, OutputType>, "entries">
): Promise<[string, OutputType][]> {
  return Array.fromAsync(storage.entries())
}
