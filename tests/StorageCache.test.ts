import assert from "node:assert"
import { test } from "node:test"
import { z } from "zod"
import { InMemoryStorage } from "@/InMemoryStorage.js"
import { StorageCache } from "@/StorageCache.js"
import type { Storage } from "@/Storage.js"

// Test schemas
const UserSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
})

type User = z.infer<typeof UserSchema>

const NumberSchema = z.number()

// Mock Storage that throws errors
class FailingStorage implements Storage {
  async set(): Promise<void> {
    this._throw()
  }

  async get(): Promise<string | undefined> {
    this._throw()
  }

  async delete(): Promise<void> {
    this._throw()
  }

  async clear(): Promise<void> {
    this._throw()
  }

  private _throw(): never {
    throw new Error("Storage error")
  }
}

test("StorageCache stores and retrieves value", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const key = { userId: 1 }
  const value: User = { id: 1, name: "John", email: "john@example.com" }

  const setResult = await cache.trySet(key, value)
  assert.strictEqual(setResult, true)

  const cachedValue = await cache.tryGet(key)
  assert.deepStrictEqual(cachedValue, value)

  await cache.clear()
})

test("StorageCache returns undefined for non-existent key", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const cachedValue = await cache.tryGet({ userId: 999 })
  assert.strictEqual(cachedValue, undefined)

  await cache.clear()
})

test("StorageCache validates value against schema", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const key = { userId: 1 }
  const value: User = { id: 1, name: "John", email: "john@example.com" }

  await cache.trySet(key, value)

  // Try to get value with invalid data in storage
  // Create new cache with same storage but invalid data
  const storage = new InMemoryStorage()
  await storage.set("test-key", JSON.stringify({ invalid: "data" }))

  const cacheWithInvalidData = new StorageCache<{ userId: number }, User>({
    storage,
    schema: UserSchema,
    getStorageKey: () => "test-key",
  })

  const result = await cacheWithInvalidData.tryGet({ userId: 1 })
  assert.strictEqual(result, undefined)

  await cache.clear()
  await cacheWithInvalidData.clear()
  await storage.clear()
})

test("StorageCache uses custom key generation function", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
    getStorageKey: key => `user:${key.userId}`,
  })

  const key = { userId: 42 }
  const value: User = { id: 42, name: "Alice", email: "alice@example.com" }

  await cache.trySet(key, value)

  // Verify value is stored with custom key
  const storage = new InMemoryStorage()
  const cacheWithSameStorage = new StorageCache<{ userId: number }, User>({
    storage,
    schema: UserSchema,
    getStorageKey: key => `user:${key.userId}`,
  })

  await cacheWithSameStorage.trySet(key, value)
  const storedValue = await storage.get("user:42")
  assert.notStrictEqual(storedValue, undefined)
  assert.deepStrictEqual(JSON.parse(storedValue!), value)

  await cache.clear()
  await cacheWithSameStorage.clear()
  await storage.clear()
})

test("StorageCache uses custom TTL", async () => {
  const storage = new InMemoryStorage()
  const cache = new StorageCache<{ key: string }, number>({
    storage,
    schema: NumberSchema,
    ttl: 50,
  })

  const key = { key: "test" }
  await cache.trySet(key, 42)

  assert.strictEqual(await cache.tryGet(key), 42)

  // Wait for TTL to expire
  await new Promise(resolve => setTimeout(resolve, 100))

  assert.strictEqual(await cache.tryGet(key), undefined)

  await cache.clear()
  await storage.clear()
})

test("StorageCache uses default TTL when not specified", async () => {
  const cache = new StorageCache<{ key: string }, number>({
    schema: NumberSchema,
  })

  // Verify default TTL is applied (value should persist)
  const key = { key: "test" }
  await cache.trySet(key, 42)

  await new Promise(resolve => setTimeout(resolve, 100))
  assert.strictEqual(await cache.tryGet(key), 42)

  await cache.clear()
})

test("StorageCache deletes value", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const key = { userId: 1 }
  const value: User = { id: 1, name: "John", email: "john@example.com" }

  await cache.trySet(key, value)
  assert.notStrictEqual(await cache.tryGet(key), undefined)

  const deleteResult = await cache.delete(key)
  assert.strictEqual(deleteResult, true)
  assert.strictEqual(await cache.tryGet(key), undefined)

  await cache.clear()
})

test("StorageCache clears all values", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const key1 = { userId: 1 }
  const key2 = { userId: 2 }
  const value1: User = { id: 1, name: "John", email: "john@example.com" }
  const value2: User = { id: 2, name: "Jane", email: "jane@example.com" }

  await cache.trySet(key1, value1)
  await cache.trySet(key2, value2)

  const clearResult = await cache.clear()
  assert.strictEqual(clearResult, true)

  assert.strictEqual(await cache.tryGet(key1), undefined)
  assert.strictEqual(await cache.tryGet(key2), undefined)
})

test("StorageCache handles storage errors in tryGet", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    storage: new FailingStorage(),
    schema: UserSchema,
  })

  const result = await cache.tryGet({ userId: 1 })
  assert.strictEqual(result, undefined)
})

test("StorageCache handles storage errors in trySet", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    storage: new FailingStorage(),
    schema: UserSchema,
  })

  const value: User = { id: 1, name: "John", email: "john@example.com" }
  const result = await cache.trySet({ userId: 1 }, value)
  assert.strictEqual(result, false)
})

test("StorageCache handles storage errors in delete", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    storage: new FailingStorage(),
    schema: UserSchema,
  })

  const result = await cache.delete({ userId: 1 })
  assert.strictEqual(result, false)
})

test("StorageCache handles storage errors in clear", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    storage: new FailingStorage(),
    schema: UserSchema,
  })

  const result = await cache.clear()
  assert.strictEqual(result, false)
})

test("StorageCache handles invalid JSON in storage", async () => {
  const storage = new InMemoryStorage()
  await storage.set("invalid-json", "not a json")

  const cache = new StorageCache<{ key: string }, User>({
    storage,
    schema: UserSchema,
    getStorageKey: () => "invalid-json",
  })

  const result = await cache.tryGet({ key: "test" })
  assert.strictEqual(result, undefined)

  await cache.clear()
  await storage.clear()
})

test("StorageCache overwrites existing value", async () => {
  const cache = new StorageCache<{ userId: number }, User>({
    schema: UserSchema,
  })

  const key = { userId: 1 }
  const value1: User = { id: 1, name: "John", email: "john@example.com" }
  const value2: User = { id: 1, name: "Jane", email: "jane@example.com" }

  await cache.trySet(key, value1)
  await cache.trySet(key, value2)

  const cachedValue = await cache.tryGet(key)
  assert.deepStrictEqual(cachedValue, value2)

  await cache.clear()
})

test("StorageCache works with primitive types", async () => {
  const cache = new StorageCache<{ key: string }, number>({
    schema: NumberSchema,
  })

  const key = { key: "number" }
  await cache.trySet(key, 42)

  const value = await cache.tryGet(key)
  assert.strictEqual(value, 42)

  await cache.clear()
})

test("StorageCache works with arrays", async () => {
  const ArraySchema = z.array(z.string())
  const cache = new StorageCache<{ key: string }, string[]>({
    schema: ArraySchema,
  })

  const key = { key: "array" }
  const value = ["a", "b", "c"]

  await cache.trySet(key, value)
  const cachedValue = await cache.tryGet(key)
  assert.deepStrictEqual(cachedValue, value)

  await cache.clear()
})

test("StorageCache works with complex nested objects", async () => {
  const ComplexSchema = z.object({
    id: z.number(),
    metadata: z.object({
      tags: z.array(z.string()),
      count: z.number(),
    }),
  })

  const cache = new StorageCache<{ key: string }, z.infer<typeof ComplexSchema>>({
    schema: ComplexSchema,
  })

  const key = { key: "complex" }
  const value = {
    id: 1,
    metadata: {
      tags: ["tag1", "tag2"],
      count: 2,
    },
  }

  await cache.trySet(key, value)
  const cachedValue = await cache.tryGet(key)
  assert.deepStrictEqual(cachedValue, value)

  await cache.clear()
})

test("StorageCache uses default storage when not specified", async () => {
  const cache = new StorageCache<{ key: string }, number>({
    schema: NumberSchema,
  })

  const key = { key: "test" }
  await cache.trySet(key, 42)

  const value = await cache.tryGet(key)
  assert.strictEqual(value, 42)

  await cache.clear()
})

test("StorageCache uses default key generation when not specified", async () => {
  const storage = new InMemoryStorage()
  const cache = new StorageCache<{ id: number }, number>({
    storage,
    schema: NumberSchema,
  })

  const key = { id: 123 }
  await cache.trySet(key, 42)

  // Verify key is generated via JSON.stringify
  const storedValue = await storage.get(JSON.stringify(key))
  assert.notStrictEqual(storedValue, undefined)
  assert.strictEqual(JSON.parse(storedValue!), 42)

  await cache.clear()
  await storage.clear()
})

test("StorageCache uses default schema when not specified", async () => {
  const cache = new StorageCache<{ key: string }, unknown>({})

  const key = { key: "test" }
  const value = { any: "data", number: 42 }

  await cache.trySet(key, value)
  const cachedValue = await cache.tryGet(key)
  assert.deepStrictEqual(cachedValue, value)

  await cache.clear()
})
