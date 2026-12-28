import assert from "node:assert/strict"
import { test } from "node:test"
import { BasicInMemoryStorage } from "#/basic/neutral/BasicInMemoryStorage.ts"
import { BasicProxyStorage } from "#/basic/neutral/BasicProxyStorage.ts"
import { assertBasicStorageContract, stringSamples } from "#tests/basic/storage-contract.ts"

test("BasicProxyStorage satisfies the storage contract", async () => {
  const inner = new BasicInMemoryStorage<string>({
    toInternal: value => value,
    fromInternal: raw => raw,
  })
  const storage = new BasicProxyStorage({ storage: inner })

  await assertBasicStorageContract(storage, stringSamples, "BasicProxyStorage")
})

test("BasicProxyStorage writes through to the inner storage", async () => {
  const inner = new BasicInMemoryStorage<string>({
    toInternal: value => value,
    fromInternal: raw => raw,
  })
  const storage = new BasicProxyStorage({ storage: inner })

  await storage.set("key", "value")
  assert.strictEqual(await inner.get("key"), "value")

  await storage.clear()
  assert.strictEqual(await inner.get("key"), undefined)
})
