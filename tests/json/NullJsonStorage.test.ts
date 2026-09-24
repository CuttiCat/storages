import assert from "node:assert"
import { test } from "node:test"
import { NullJsonStorage } from "@/json/NullJsonStorage.js"

test("NullJsonStorage always returns undefined for get", async () => {
  const storage = new NullJsonStorage<string>()
  assert.strictEqual(await storage.get("any"), undefined)
  await storage.set("key", "value")
  assert.strictEqual(await storage.get("key"), undefined)
})

test("NullJsonStorage set and delete do nothing", async () => {
  const storage = new NullJsonStorage<string>()
  await storage.set("key", "value")
  await storage.delete("key")
  await storage.clear()
  assert.strictEqual(await storage.get("key"), undefined)
})

test("NullJsonStorage clear does nothing", async () => {
  const storage = new NullJsonStorage<string>()
  await storage.set("a", "1")
  await storage.clear()
  assert.strictEqual(await storage.get("a"), undefined)
})
