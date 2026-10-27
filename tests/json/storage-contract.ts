import type { DeepReadonly } from "@cutticat/types"
import type { JsonStorage } from "@/json/JsonStorage.js"
import { assertBasicStorageContract } from "@tests/basic/storage-contract.js"

/**
 * Asserts the behavior every storing {@link JsonStorage} must share.
 *
 * Uses {@link assertBasicStorageContract} with a string, a second string, and an object. A null
 * storage keeps nothing, so it does not belong here.
 *
 * @param storage - Backend under test. One instance per run.
 * @param label - Shown in assertion messages.
 * @returns Promise that resolves when every contract assertion has passed.
 */
export async function assertJsonStorageContract(
  storage: JsonStorage,
  label: string
): Promise<void> {
  const user = { id: 1, name: "John" }

  await assertBasicStorageContract<DeepReadonly<unknown>, unknown, unknown>(
    storage,
    {
      entries: [
        { key: "first", value: "one" },
        { key: "second", value: "two" },
        { key: "user", value: user },
      ],
      replaced: "replaced",
    },
    label
  )
}
