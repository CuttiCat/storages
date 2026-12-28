import assert from "node:assert/strict"
import { test } from "node:test"
import { BlobInMemoryStorage } from "#/blob/neutral/BlobInMemoryStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import { assertBlobStorageContract } from "#tests/blob/storage-contract.ts"
import { mustGet } from "#tests/helpers/assertions.ts"
import { streamOf } from "#tests/helpers/streams.ts"

test("BlobInMemoryStorage satisfies the blob contract", async () => {
  await assertBlobStorageContract(new BlobInMemoryStorage(), "BlobInMemoryStorage")
})

test("BlobInMemoryStorage stores bytes, metadata, and a fresh stream on each read", async () => {
  let now = 1_700_000_000_000
  const storage = new BlobInMemoryStorage({ now: () => now })
  const payload = Uint8Array.from([1, 2, 3, 4])

  await storage.set("photo", streamOf(payload.subarray(0, 2), payload.subarray(2)), {
    contentType: "image/png",
  })

  const head = await storage.head("photo")
  assert.deepStrictEqual(head, {
    size: 4,
    contentType: "image/png",
    createdAt: now,
    modifiedAt: now,
  })
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)

  const again = await mustGet(storage, "photo")
  assert.deepStrictEqual(await readStreamBytes(again), payload)

  now = 1_700_000_000_500
  await storage.set("photo", streamOf(Uint8Array.from([9])))

  const replaced = await storage.head("photo")
  assert.strictEqual(replaced?.size, 1)
  assert.strictEqual(replaced?.contentType, undefined)
  assert.strictEqual(replaced?.createdAt, now)
  assert.strictEqual(replaced?.modifiedAt, now)
})
