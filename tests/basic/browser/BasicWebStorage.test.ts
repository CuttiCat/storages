import assert from "node:assert/strict"
import { test } from "node:test"
import { BasicWebStorage } from "#/basic/browser/BasicWebStorage.ts"
import type { BasicStorageEntry } from "#/basic/utils/entries.ts"
import { assertBasicStorageContract, stringSamples } from "#tests/basic/storage-contract.ts"
import { FakeWebStorage } from "#tests/fakes/FakeWebStorage.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"

// Tests

test("BasicWebStorage satisfies the storage contract", async () => {
  const storage = openStrings(new FakeWebStorage())
  await assertBasicStorageContract(storage, stringSamples, "BasicWebStorage")
})

test("BasicWebStorage drops an expired entry", async () => {
  let now = 1_000
  const store = new FakeWebStorage()
  const storage = openStrings(store, () => now)

  await storage.set("live", "yes")
  await storage.set("key", "value", { ttl: 100 })

  assert.deepStrictEqual(JSON.parse(store.getItem("app:key") ?? ""), {
    value: "value",
    expiresAt: 1_100,
  })
  assert.strictEqual(await storage.get("key"), "value")

  now = 1_100
  assert.strictEqual(await storage.get("key"), undefined)
  assert.strictEqual(store.getItem("app:key"), null)
  assert.deepStrictEqual(await collectKeys(storage), ["live"])
  assert.strictEqual(await storage.get("live"), "yes")
})

test("BasicWebStorage clears and lists only its prefix", async () => {
  const store = new FakeWebStorage()
  const storage = openStrings(store)

  await storage.set("key", "value")
  store.setItem("other", "keep")

  assert.deepStrictEqual(await collectKeys(storage), ["key"])
  await storage.clear()

  assert.strictEqual(await storage.get("key"), undefined)
  assert.strictEqual(store.getItem("other"), "keep")
})

test("BasicWebStorage stores the internal form", async () => {
  const store = new FakeWebStorage()
  const storage = new BasicWebStorage<string, { text: string }, { text: string }, string>({
    webStorage: store,
    prefix: "app:",
    now: () => 1_000,
    toInternal: (value, options) => ({ text: `${value}:${options?.ttl ?? ""}` }),
    fromInternal: raw => raw.text,
    serializeInternal: entry => JSON.stringify(entry),
    deserializeInternal: raw => JSON.parse(raw) as BasicStorageEntry<{ text: string }>,
  })

  await storage.set("key", "value", { ttl: 50 })

  assert.deepStrictEqual(JSON.parse(store.getItem("app:key") ?? ""), {
    value: { text: "value:50" },
    expiresAt: 1_050,
  })
  assert.strictEqual(await storage.get("key"), "value:50")
})

// Helpers

function openStrings(store: FakeWebStorage, now: () => number = Date.now) {
  return new BasicWebStorage<string>({
    webStorage: store,
    prefix: "app:",
    now,
    toInternal: value => value,
    fromInternal: raw => raw,
    serializeInternal: entry => JSON.stringify(entry),
    deserializeInternal: raw => JSON.parse(raw) as BasicStorageEntry<string>,
  })
}
