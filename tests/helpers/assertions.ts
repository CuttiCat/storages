import assert from "node:assert/strict"
import type { BasicStorage } from "#/basic/BasicStorage.ts"

/**
 * Reads `key` and fails when the storage has no value.
 *
 * A stored value may be falsy. Only `undefined`, the missing-key result, fails.
 *
 * @param storage - Any storage with `get`.
 * @param key - Storage key.
 * @param message - Assertion text when the key is missing.
 * @returns The stored value.
 */
export async function mustGet<Value>(
  storage: Pick<BasicStorage<unknown, Value>, "get">,
  key: string,
  message?: string
): Promise<Value> {
  const value = await storage.get(key)
  if (value === undefined) assert.fail(message ?? `${key} is stored`)
  return value
}
