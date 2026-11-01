import assert from "node:assert"
import { test } from "node:test"
import { JsonNullStorage } from "@/json/neutral/JsonNullStorage.js"
import { collectEntries, collectKeys, collectValues } from "@tests/helpers/iteration.js"

test("JsonNullStorage keeps nothing", async () => {
  const storage = new JsonNullStorage<string>()

  assert.strictEqual(await storage.get("any"), undefined)

  await storage.set("key", "value")
  await storage.delete("key")
  await storage.set("a", "1")
  await storage.clear()

  assert.strictEqual(await storage.get("key"), undefined)
  assert.strictEqual(await storage.get("a"), undefined)
  assert.deepStrictEqual(await collectKeys(storage), [])
  assert.deepStrictEqual(await collectValues(storage), [])
  assert.deepStrictEqual(await collectEntries(storage), [])
})
