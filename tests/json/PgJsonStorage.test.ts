import assert from "node:assert"
import { test } from "node:test"
import type { Pool } from "pg"
import { z } from "zod"
import { PgJsonStorage } from "@/json/PgJsonStorage.js"
import { createFakePgPool } from "../fakes/FakePgPool.js"

test("PgJsonStorage stores and retrieves value", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool, tableName: "test_storage" })

  await storage.set("key1", "value1")
  assert.strictEqual(await storage.get("key1"), "value1")
})

test("PgJsonStorage returns undefined for non-existent key", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool })

  assert.strictEqual(await storage.get("missing"), undefined)
})

test("PgJsonStorage deletes value", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool })

  await storage.set("key1", "value1")
  await storage.delete("key1")
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("PgJsonStorage clears all values", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool })

  await storage.set("key1", "value1")
  await storage.set("key2", "value2")
  await storage.clear()
  assert.strictEqual(await storage.get("key1"), undefined)
  assert.strictEqual(await storage.get("key2"), undefined)
})

test("PgJsonStorage stores and retrieves objects", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool })

  const obj = { id: 1, name: "John" }
  await storage.set("user:1", obj)
  assert.deepStrictEqual(await storage.get("user:1"), obj)
})

test("PgJsonStorage returns undefined after TTL expires", async () => {
  const pool = createFakePgPool()
  let now = 1000
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool, now: () => now })

  await storage.set("key1", "value1", 100)
  assert.strictEqual(await storage.get("key1"), "value1")
  now = 1200
  assert.strictEqual(await storage.get("key1"), undefined)
})

test("PgJsonStorage with schema returns typed value for valid data", async () => {
  const pool = createFakePgPool()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool, schema })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("PgJsonStorage overwrites existing value", async () => {
  const pool = createFakePgPool()
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool })

  await storage.set("key1", "value1")
  await storage.set("key1", "value2")
  assert.strictEqual(await storage.get("key1"), "value2")
})

test("PgJsonStorage with schema returns undefined for invalid data", async () => {
  const pool = createFakePgPool()
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new PgJsonStorage({ pool: pool as unknown as Pool, schema })

  pool.injectRow("bad", { invalid: "data" })
  const result = await storage.get("bad")
  assert.strictEqual(result, undefined)
})

test("PgJsonStorage throws on invalid data when throwOnParseError is true", async () => {
  const pool = createFakePgPool()
  const schema = z.object({ id: z.number() })
  const storage = new PgJsonStorage({
    pool: pool as unknown as Pool,
    schema,
    throwOnParseError: true,
  })

  pool.injectRow("bad", { id: "not-a-number" })
  await assert.rejects(() => storage.get("bad"), z.ZodError)
})
