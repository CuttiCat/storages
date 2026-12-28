import assert from "node:assert/strict"
import type { BlobStorage } from "#/blob/BlobStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import { assertBasicStorageContract } from "#tests/basic/storage-contract.ts"
import { mustGet } from "#tests/helpers/assertions.ts"
import { streamOf } from "#tests/helpers/streams.ts"

/**
 * Asserts the behavior every storing {@link BlobStorage} must share.
 *
 * Uses {@link assertBasicStorageContract} on the bytes, then checks `head`: a missing key matches
 * `get`, and a stored body reports its size with no media type. A null storage keeps nothing, so
 * it does not belong here.
 *
 * @param storage - Backend under test. One instance per run.
 * @param label - Shown in assertion messages.
 * @returns Promise that resolves when every contract assertion has passed.
 */
export async function assertBlobStorageContract(
  storage: BlobStorage,
  label: string
): Promise<void> {
  const photo = Uint8Array.from([1, 2, 3])
  const other = Uint8Array.from([4])
  const empty = new Uint8Array()
  const replaced = Uint8Array.from([9])

  await assertBasicStorageContract(
    storage,
    {
      entries: [
        { key: "photo", value: photo },
        { key: "other", value: other },
        { key: "empty", value: empty },
      ],
      replaced,
      toInput: value => streamOf(value),
      fromOutput: readStreamBytes,
      onMissing: async key => {
        assert.strictEqual(await storage.head(key), undefined, `${label}: head of ${key}`)
      },
      onStored: async (key, value) => {
        const head = await storage.head(key)
        assert.strictEqual(head?.size, value.byteLength, `${label}: head size of ${key}`)
        assert.strictEqual(
          head?.contentType,
          undefined,
          `${label}: head has no media type for ${key}`
        )
        assert.deepStrictEqual(await readStored(key), value, `${label}: a later get rereads ${key}`)
      },
    },
    label
  )

  async function readStored(key: string): Promise<Uint8Array> {
    return readStreamBytes(await mustGet(storage, key, `${label}: ${key} is stored`))
  }
}
