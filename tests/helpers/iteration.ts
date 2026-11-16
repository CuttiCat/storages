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
  return collectAsync(storage.keys())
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
  return collectAsync(storage.values())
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
  return collectAsync(storage.entries())
}

/**
 * Collects an async iterator into an array.
 *
 * @param items - Iterator to read.
 * @returns Items in iteration order.
 */
export async function collectAsync<Item>(items: AsyncIterable<Item>): Promise<Item[]> {
  const collected: Item[] = []
  for await (const item of items) collected.push(item)
  return collected
}
