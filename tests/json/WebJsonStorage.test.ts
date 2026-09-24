import assert from "node:assert"
import { test } from "node:test"
import { z } from "zod"
import { WebJsonStorage } from "@/json/WebJsonStorage.js"
import { createFakeWebStore } from "../fakes/web-store.js"

test("WebJsonStorage stores and retrieves value", async () => {
  const storage = new WebJsonStorage({ storage: createFakeWebStore(), prefix: "app:" })

  await storage.set("key1", "value1")
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("WebJsonStorage returns undefined for non-existent key", async () => {
  const storage = new WebJsonStorage({ storage: createFakeWebStore(), prefix: "app:" })

  assert.strictEqual(await storage.get("missing"), undefined)
})

test("WebJsonStorage deletes value", async () => {
  const storage = new WebJsonStorage({ storage: createFakeWebStore(), prefix: "app:" })

  await storage.set("key1", "value1")
  await storage.delete("key1")
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("WebJsonStorage clears only keys with prefix", async () => {
  const store = createFakeWebStore()
  const storage = new WebJsonStorage({ storage: store, prefix: "app:" })

  await storage.set("key1", "value1")
  store.setItem("other:key", "keep")
  await storage.clear()

  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(store.getItem("other:key"), "keep")
})

test("WebJsonStorage stores and retrieves objects", async () => {
  const storage = new WebJsonStorage<{ id: number; name: string }>({
    storage: createFakeWebStore(),
    prefix: "app:",
  })
  const obj = { id: 1, name: "John" }

  await storage.set("user:1", obj)
  assert.deepStrictEqual(await storage.get("user:1"), obj)
})

test("WebJsonStorage returns undefined after TTL expires", async () => {
  let now = 1000
  const storage = new WebJsonStorage<string>({
    storage: createFakeWebStore(),
    prefix: "app:",
    now: () => now,
  })

  await storage.set("key1", "value1", 100)
  assert.strictEqual(await storage.get("key1"), "value1")
  now = 1200
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("WebJsonStorage handles Infinity TTL", async () => {
  const storage = new WebJsonStorage<string>({ storage: createFakeWebStore(), prefix: "app:" })

  await storage.set("key1", "value1", Number.POSITIVE_INFINITY)
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("WebJsonStorage with schema returns typed value for valid data", async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new WebJsonStorage({
    storage: createFakeWebStore(),
    prefix: "app:",
    schema,
  })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("WebJsonStorage with schema returns undefined for invalid data", async () => {
  const store = createFakeWebStore()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new WebJsonStorage({ storage: store, prefix: "app:", schema })

  store.setItem("app:bad", JSON.stringify({ value: { invalid: "data" } }))
  assert.strictEqual(await storage.get("bad"), undefined)
})

test("WebJsonStorage throws on invalid data when throwOnParseError is true", async () => {
  const store = createFakeWebStore()
  const schema = z.object({ id: z.number() })
  const storage = new WebJsonStorage({
    storage: store,
    prefix: "app:",
    schema,
    throwOnParseError: true,
  })

  store.setItem("app:bad", JSON.stringify({ value: { id: "not-a-number" } }))
  await assert.rejects(() => storage.get("bad"), z.ZodError)
})

test("WebJsonStorage defaults to an empty prefix", async () => {
  const store = createFakeWebStore()
  const storage = new WebJsonStorage({ storage: store })

  await storage.set("key1", "value1")
  store.setItem("other", "keep")
  await storage.clear()

  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(store.getItem("other"), null)
})

test("WebJsonStorage removes a broken envelope on read", async () => {
  const store = createFakeWebStore()
  const storage = new WebJsonStorage({ storage: store, prefix: "app:" })

  store.setItem("app:bad", "not-json")
  assert.strictEqual(await storage.get("bad"), undefined)
  assert.strictEqual(store.getItem("app:bad"), null)
})
