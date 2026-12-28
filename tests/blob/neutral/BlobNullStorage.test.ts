import assert from "node:assert/strict"
import { test } from "node:test"
import { BlobNullStorage } from "#/blob/neutral/BlobNullStorage.ts"
import { collectEntries, collectKeys, collectValues } from "#tests/helpers/iteration.ts"
import { streamOf } from "#tests/helpers/streams.ts"

test("BlobNullStorage keeps nothing", async () => {
  const storage = new BlobNullStorage()
  await storage.set("photo", streamOf(Uint8Array.from([1])), { contentType: "image/png", ttl: 50 })
  assert.strictEqual(await storage.get("photo"), undefined)
  assert.strictEqual(await storage.head("photo"), undefined)
  assert.deepStrictEqual(await collectKeys(storage), [])
  assert.deepStrictEqual(await collectValues(storage), [])
  assert.deepStrictEqual(await collectEntries(storage), [])

  await storage.delete("photo")
  await storage.clear()
  assert.strictEqual(await storage.get("photo"), undefined)
  assert.strictEqual(await storage.head("photo"), undefined)
})
