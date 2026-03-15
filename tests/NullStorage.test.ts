import assert from "node:assert"
import { test } from "node:test"
import { NullStorage } from "@/NullStorage.js"

test("NullStorage always returns undefined for get", async () => {
  const storage = new NullStorage<string>()
  assert.strictEqual(await storage.get("any"), undefined)
  await storage.set("key", "value")
  assert.strictEqual(await storage.get("key"), undefined)
})

test("NullStorage set and delete do nothing", async () => {
  const storage = new NullStorage<string>()
  await storage.set("key", "value")
  await storage.delete("key")
  await storage.clear()
  assert.strictEqual(await storage.get("key"), undefined)
})

test("NullStorage clear does nothing", async () => {
  const storage = new NullStorage<string>()
  await storage.set("a", "1")
  await storage.clear()
  assert.strictEqual(await storage.get("a"), undefined)
})
