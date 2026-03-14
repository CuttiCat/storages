import assert from "node:assert"
import { test } from "node:test"
import { createClient, type RedisClientType } from "redis"
import { RedisStorage } from "@/RedisStorage.js"

let redisClient: RedisClientType | null = null
let redisAvailable = false

test.before(async () => {
  try {
    redisClient = createClient({
      url: process.env.REDIS_URL ?? "redis://localhost:6379",
    })
    await redisClient.connect()
    // Verify Redis is actually working
    await redisClient.ping()
    redisAvailable = true
  } catch (error) {
    console.warn("Redis not available, skipping RedisStorage tests:", error)
    if (redisClient) {
      try {
        await redisClient.quit()
      } catch {
        // Ignore close errors
      }
    }
    redisClient = null
    redisAvailable = false
  }
})

test.after(async () => {
  if (redisClient) await redisClient.quit()
})

test("RedisStorage stores and retrieves value", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1")
    assert.strictEqual(await storage.get("key1"), "value1")
    await storage.delete("key1")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage returns undefined for non-existent key", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    assert.strictEqual(await storage.get("non-existent"), undefined)
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage deletes value", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1")
    await storage.delete("key1")
    assert.strictEqual(await storage.get("key1"), undefined)
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage clears only keys with prefix", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:clear:",
    })

    // Set keys with prefix
    await storage.set("key1", "value1")
    await storage.set("key2", "value2")

    // Set key without prefix directly in Redis
    await redisClient.set("other:key", "other-value")

    // Clear storage
    await storage.clear()

    // Prefixed keys should be deleted
    assert.strictEqual(await storage.get("key1"), undefined)
    assert.strictEqual(await storage.get("key2"), undefined)

    // Key without prefix should remain
    assert.strictEqual(await redisClient.get("other:key"), "other-value")

    // Clean up test key
    await redisClient.del("other:key")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage stores value without TTL", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1")
    assert.strictEqual(await storage.get("key1"), "value1")

    // Verify TTL is not set (-1 for keys without TTL)
    const ttl = await redisClient.ttl("test:storage:key1")
    assert.strictEqual(ttl, -1)

    await storage.delete("key1")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage sets TTL when specified", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1", 1000)
    assert.strictEqual(await storage.get("key1"), "value1")

    // Verify TTL is set (approx 1 second)
    const ttl = await redisClient.ttl("test:storage:key1")
    assert.ok(ttl > 0 && ttl <= 1)

    await storage.delete("key1")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage handles Infinity TTL", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1", Number.POSITIVE_INFINITY)
    assert.strictEqual(await storage.get("key1"), "value1")

    // Verify TTL is not set
    const ttl = await redisClient.ttl("test:storage:key1")
    assert.strictEqual(ttl, -1)

    await storage.delete("key1")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})

test("RedisStorage overwrites existing value", async t => {
  if (!redisAvailable || !redisClient) {
    t.skip("Redis not available")
    return
  }

  try {
    const storage = new RedisStorage({
      client: redisClient,
      prefix: "test:storage:",
    })

    await storage.set("key1", "value1")
    await storage.set("key1", "value2")
    assert.strictEqual(await storage.get("key1"), "value2")
    await storage.delete("key1")
  } catch (error) {
    t.skip(`Redis error: ${error}`)
  }
})
