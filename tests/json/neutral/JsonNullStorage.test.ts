import assert from "node:assert"
import { test } from "node:test"
import { JsonNullStorage } from "@/json/neutral/JsonNullStorage.js"
import { collectEntries, collectKeys, collectValues } from "@tests/helpers/iteration.js"

test("JsonNullStorage returns undefined for every get", async () => {
  const storage = new JsonNullStorage<string>()

  assert.strictEqual(await storage.get("any"), undefined)
  await storage.set("key", "value")
  assert.strictEqual(await storage.get("key"), undefined)
  assert.deepStrictEqual(await collectKeys(storage), [])
  assert.deepStrictEqual(await collectValues(storage), [])
  assert.deepStrictEqual(await collectEntries(storage), [])
})

test("JsonNullStorage set and delete do nothing", async () => {
  const storage = new JsonNullStorage<string>()

  await storage.set("key", "value")
  await storage.delete("key")
  await storage.clear()
  assert.strictEqual(await storage.get("key"), undefined)
})

test("JsonNullStorage clear does nothing", async () => {
  const storage = new JsonNullStorage<string>()

  await storage.set("a", "1")
  await storage.clear()
  assert.strictEqual(await storage.get("a"), undefined)
})
