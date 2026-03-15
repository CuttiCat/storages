import assert from "node:assert"
import { join } from "node:path"
import { test } from "node:test"
import { z } from "zod"
import { withTempDir, writeJsonFile } from "@moontalk/fs-extras"
import { FileStorage } from "@/FileStorage.js"

/** Простой keyToPath для тестов: ключ → dir/key.json */
function testKeyToPath(dir: string) {
  return (key: string) => join(dir, `${key}.json`)
}

test("FileStorage stores and retrieves value (default keyToPath)", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<string>({ rootDir: dir })
    await storage.set("key1", "value1")
    assert.strictEqual(await storage.get("key1"), "value1")
  })
})

test("FileStorage stores and retrieves value with custom keyToPath", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<string>({ rootDir: dir, keyToPath: testKeyToPath(dir) })
    await storage.set("key1", "value1")
    assert.strictEqual(await storage.get("key1"), "value1")
  })
})

test("FileStorage returns undefined for non-existent key", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<string>({ rootDir: dir, keyToPath: testKeyToPath(dir) })
    assert.strictEqual(await storage.get("missing"), undefined)
  })
})

test("FileStorage deletes value", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<string>({ rootDir: dir, keyToPath: testKeyToPath(dir) })
    await storage.set("key1", "value1")
    await storage.delete("key1")
    assert.strictEqual(await storage.get("key1"), undefined)
  })
})

test("FileStorage clears all values", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<string>({ rootDir: dir, keyToPath: testKeyToPath(dir) })
    await storage.set("key1", "value1")
    await storage.set("key2", "value2")
    await storage.clear()
    assert.strictEqual(await storage.get("key1"), undefined)
    assert.strictEqual(await storage.get("key2"), undefined)
  })
})

test("FileStorage stores and retrieves objects", async () => {
  await withTempDir(async dir => {
    const storage = new FileStorage<{ id: number; name: string }>({
      rootDir: dir,
      keyToPath: testKeyToPath(dir),
    })
    const obj = { id: 1, name: "John" }
    await storage.set("user:1", obj)
    assert.deepStrictEqual(await storage.get("user:1"), obj)
  })
})

test("FileStorage returns undefined after TTL expires", async () => {
  await withTempDir(async dir => {
    let now = 1000
    const storage = new FileStorage<string>({
      rootDir: dir,
      now: () => now,
      keyToPath: testKeyToPath(dir),
    })
    await storage.set("key1", "value1", 100)
    assert.strictEqual(await storage.get("key1"), "value1")
    now = 1200
    assert.strictEqual(await storage.get("key1"), undefined)
  })
})

test("FileStorage with schema returns typed value for valid data", async () => {
  await withTempDir(async dir => {
    const schema = z.object({ id: z.number(), name: z.string() })
    const storage = new FileStorage({ rootDir: dir, schema, keyToPath: testKeyToPath(dir) })
    await storage.set("user:1", { id: 1, name: "John" })
    const user = await storage.get("user:1")
    assert.strictEqual(user?.id, 1)
    assert.strictEqual(user?.name, "John")
  })
})

test("FileStorage with schema returns undefined for invalid data", async () => {
  await withTempDir(async dir => {
    const keyToPath = testKeyToPath(dir)
    const schema = z.object({ id: z.number(), name: z.string() })
    const storage = new FileStorage({ rootDir: dir, schema, keyToPath })
    await storage.set("user:1", { id: 1, name: "John" })
    const filePath = keyToPath("user:1")
    await writeJsonFile(filePath, { value: { invalid: "data" }, expiresAt: undefined })
    const result = await storage.get("user:1")
    assert.strictEqual(result, undefined)
  })
})

test("FileStorage throws on invalid data when throwOnParseError is true", async () => {
  await withTempDir(async dir => {
    const keyToPath = testKeyToPath(dir)
    const schema = z.object({ id: z.number() })
    const storage = new FileStorage({ rootDir: dir, schema, throwOnParseError: true, keyToPath })
    await storage.set("key", { id: 1 })
    const filePath = keyToPath("key")
    await writeJsonFile(filePath, { value: { id: "not-a-number" }, expiresAt: undefined })
    await assert.rejects(() => storage.get("key"), z.ZodError)
  })
})
