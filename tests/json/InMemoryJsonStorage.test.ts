import assert from "node:assert"
import { test } from "node:test"
import { InMemoryJsonStorage } from "@/json/InMemoryJsonStorage.js"

test("InMemoryJsonStorage stores and retrieves value", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1")
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("InMemoryJsonStorage returns undefined for non-existent key", async () => {
  const storage = new InMemoryJsonStorage()
  assert.strictEqual(await storage.get("non-existent"), undefined)
})

test("InMemoryJsonStorage deletes value", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1")
  await storage.delete("key1")
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("InMemoryJsonStorage clears all values", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1")
  await storage.set("key2", "value2")
  await storage.clear()
  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(await storage.get("key2"), undefined)
})

test("InMemoryJsonStorage overwrites existing value", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1")
  await storage.set("key1", "value2")
  assert.strictEqual(await storage.get("key1"), "value2")
})

test("InMemoryJsonStorage stores value without TTL", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1")
  // Wait briefly to ensure value is not evicted
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("InMemoryJsonStorage deletes value after TTL expires", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1", 50)
  assert.strictEqual(await storage.get("key1"), "value1")
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("InMemoryJsonStorage resets TTL when setting new value", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1", 50)
  await new Promise(resolve => setTimeout(resolve, 30))
  await storage.set("key1", "value2", 100)
  await new Promise(resolve => setTimeout(resolve, 50))
  // Value should still exist since we set new TTL
  assert.strictEqual(await storage.get("key1"), "value2")
  await new Promise(resolve => setTimeout(resolve, 100))
  // Now it should be deleted
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("InMemoryJsonStorage handles Infinity TTL", async () => {
  const storage = new InMemoryJsonStorage()
  await storage.set("key1", "value1", Number.POSITIVE_INFINITY)
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("InMemoryJsonStorage stores and retrieves objects", async () => {
  const storage = new InMemoryJsonStorage<{ id: number; name: string }>()
  const obj = { id: 1, name: "John" }
  await storage.set("user:1", obj)
  assert.deepStrictEqual(await storage.get("user:1"), obj)
})
