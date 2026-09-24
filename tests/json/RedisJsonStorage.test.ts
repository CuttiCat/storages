import assert from "node:assert"
import { test } from "node:test"
import { z } from "zod"
import { RedisJsonStorage } from "@/json/RedisJsonStorage.js"
import { createFakeRedisClient } from "../fakes/redis-client.js"

test("RedisJsonStorage stores and retrieves value", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1")
  assert.strictEqual(await storage.get("key1"), "value1")
  await storage.delete("key1")
  await client.quit()
})

test("RedisJsonStorage returns undefined for non-existent key", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  assert.strictEqual(await storage.get("non-existent"), undefined)
  await client.quit()
})

test("RedisJsonStorage deletes value", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1")
  await storage.delete("key1")
  assert.strictEqual(await storage.get("key1"), undefined)
  await client.quit()
})

test("RedisJsonStorage clears only keys with prefix", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:clear:",
  })

  await storage.set("key1", "value1")
  await storage.set("key2", "value2")

  await client.set("other:key", "other-value")

  await storage.clear()

  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(await storage.get("key2"), undefined)
  assert.strictEqual(await client.get("other:key"), "other-value")

  await client.del("other:key")
  await client.quit()
})

test("RedisJsonStorage stores value without TTL", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1")
  assert.strictEqual(await storage.get("key1"), "value1")
  await storage.delete("key1")
  await client.quit()
})

test("RedisJsonStorage sets TTL when specified", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1", 200)
  assert.strictEqual(await storage.get("key1"), "value1")

  await new Promise(resolve => setTimeout(resolve, 300))
  assert.strictEqual(await storage.get("key1"), undefined)
  await client.quit()
})

test("RedisJsonStorage handles Infinity TTL", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1", Number.POSITIVE_INFINITY)
  assert.strictEqual(await storage.get("key1"), "value1")
  await storage.delete("key1")
  await client.quit()
})

test("RedisJsonStorage overwrites existing value", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  await storage.set("key1", "value1")
  await storage.set("key1", "value2")
  assert.strictEqual(await storage.get("key1"), "value2")
  await storage.delete("key1")
  await client.quit()
})

test("RedisJsonStorage stores and retrieves objects as JSON", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
  })

  const obj = { id: 1, name: "John" }
  await storage.set("user:1", obj)
  assert.deepStrictEqual(await storage.get("user:1"), obj)
  await storage.delete("user:1")
  await client.quit()
})

test("RedisJsonStorage with schema returns typed value for valid data", async () => {
  const client = createFakeRedisClient()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
    schema,
  })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
  await storage.delete("user:1")
  await client.quit()
})

test("RedisJsonStorage validates with schema and returns undefined for invalid data", async () => {
  const client = createFakeRedisClient()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
    schema,
  })

  await client.set("test:storage:bad", JSON.stringify({ invalid: "data" }))
  const result = await storage.get("bad")
  assert.strictEqual(result, undefined)
  await client.del("test:storage:bad")
  await client.quit()
})

test("RedisJsonStorage throws on invalid data when throwOnParseError is true", async () => {
  const client = createFakeRedisClient()
  const schema = z.object({ id: z.number() })
  const storage = new RedisJsonStorage({
    client,
    prefix: "test:storage:",
    schema,
    throwOnParseError: true,
  })

  await client.set("test:storage:bad", JSON.stringify({ id: "not-a-number" }))
  await assert.rejects(() => storage.get("bad"), z.ZodError)
  await client.del("test:storage:bad")
  await client.quit()
})

test("RedisJsonStorage defaults to an empty prefix", async () => {
  const client = createFakeRedisClient()
  const storage = new RedisJsonStorage({ client })

  await storage.set("key1", "value1")
  await client.set("other", "keep")
  assert.strictEqual(await storage.get("key1"), "value1")

  await storage.clear()
  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(await client.get("other"), null)
  await client.quit()
})
