import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import { JsonWebStorage } from "#/json/browser/JsonWebStorage.ts"
import { FakeWebStorage } from "#tests/fakes/FakeWebStorage.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"
import { assertJsonStorageContract } from "#tests/json/storage-contract.ts"

test("JsonWebStorage satisfies the storage contract", async () => {
  await assertJsonStorageContract(
    new JsonWebStorage({ webStorage: new FakeWebStorage(), prefix: "app:" }),
    "JsonWebStorage"
  )
})

test("JsonWebStorage drops an expired key while listing", async () => {
  let now = 1_000
  const store = new FakeWebStorage()
  const storage = new JsonWebStorage<string>({
    webStorage: store,
    prefix: "app:",
    now: () => now,
  })

  await storage.set("live", "yes")
  await storage.set("old", "no", { ttl: 500 })
  store.setItem("other", "keep")
  now = 1_600

  assert.deepStrictEqual(await collectKeys(storage), ["live"])
  assert.strictEqual(store.getItem("app:old"), null)
  assert.strictEqual(store.getItem("other"), "keep")
})

test("JsonWebStorage clears only keys with the prefix", async () => {
  const store = new FakeWebStorage()
  const storage = new JsonWebStorage({ webStorage: store, prefix: "app:" })

  await storage.set("key1", "value1")
  store.setItem("other:key", "keep")
  await storage.clear()

  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(store.getItem("other:key"), "keep")
})

test("JsonWebStorage with a schema returns a typed value", async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new JsonWebStorage({
    webStorage: new FakeWebStorage(),
    prefix: "app:",
    schema,
  })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("JsonWebStorage throws when a schema rejects the value", async () => {
  const store = new FakeWebStorage()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new JsonWebStorage({ webStorage: store, prefix: "app:", schema })
  const raw = JSON.stringify({ value: { invalid: "data" } })

  store.setItem("app:bad", raw)
  await assert.rejects(() => storage.get("bad"), z.ZodError)
  assert.strictEqual(store.getItem("app:bad"), raw)
})

test("JsonWebStorage defaults to the cutticat prefix", async () => {
  const store = new FakeWebStorage()
  const storage = new JsonWebStorage({ webStorage: store })

  await storage.set("key1", "value1")
  store.setItem("other", "keep")
  await storage.clear()

  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(store.getItem("cutticat:storages:json-web:key1"), null)
  assert.strictEqual(store.getItem("other"), "keep")
})

test("JsonWebStorage throws when the entry does not match the schema", async () => {
  const store = new FakeWebStorage()
  const storage = new JsonWebStorage({ webStorage: store, prefix: "app:" })

  store.setItem("app:missing", JSON.stringify({ nope: true }))
  store.setItem("app:expiry", JSON.stringify({ value: "ok", expiresAt: "tomorrow" }))
  await assert.rejects(() => storage.get("missing"), z.ZodError)
  await assert.rejects(() => storage.get("expiry"), z.ZodError)
  assert.strictEqual(store.getItem("app:missing"), JSON.stringify({ nope: true }))
  assert.strictEqual(
    store.getItem("app:expiry"),
    JSON.stringify({ value: "ok", expiresAt: "tomorrow" })
  )
})

test("JsonWebStorage throws when a value is not JSON", async () => {
  const store = new FakeWebStorage()
  const storage = new JsonWebStorage({ webStorage: store, prefix: "app:" })

  store.setItem("app:bad", "not-json")
  await assert.rejects(() => storage.get("bad"), SyntaxError)
  assert.strictEqual(store.getItem("app:bad"), "not-json")
})
