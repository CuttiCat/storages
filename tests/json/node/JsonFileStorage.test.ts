import assert from "node:assert/strict"
import { access, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { z } from "zod"
import { withTempDir, writeJsonFile } from "@cutticat/fs-extras"
import { JsonFileStorage } from "#/json/node/JsonFileStorage.ts"
import { collectEntries, collectKeys, collectValues } from "#tests/helpers/iteration.ts"
import { assertJsonStorageContract } from "#tests/json/storage-contract.ts"

// Tests

test("JsonFileStorage satisfies the storage contract", async () => {
  await withTempDir(async dir => {
    await assertJsonStorageContract(new JsonFileStorage({ rootDir: dir }), "JsonFileStorage")
  })
})

test("JsonFileStorage lists keys from the directory", async () => {
  await withTempDir(async dir => {
    let now = 1_000
    const storage = new JsonFileStorage<string>({
      rootDir: dir,
      keyToPath: key => join("nested", `${key}.json`),
      pathToKey: relativePath => relativePath.slice("nested/".length, -".json".length),
      now: () => now,
    })

    await storage.set("left", "1")
    await storage.set("right", "2", { ttl: 500 })
    now = 1_600

    assert.deepStrictEqual(await collectKeys(storage), ["left"])
    await assert.rejects(() => readFile(join(dir, "nested", "right.json")), { code: "ENOENT" })
    assert.deepStrictEqual(await collectValues(storage), ["1"])
    assert.deepStrictEqual(await collectEntries(storage), [["left", "1"]])

    await storage.clear()
    assert.deepStrictEqual(await collectKeys(storage), [])
  })
})

test("JsonFileStorage stores a value with a custom keyToPath", async () => {
  await withTempDir(async dir => {
    const storage = new JsonFileStorage<string>({ rootDir: dir, keyToPath: testKeyToPath })

    await storage.set("key1", "value1")
    assert.strictEqual(await storage.get("key1"), "value1")
  })
})

test("JsonFileStorage with a schema returns a typed value", async () => {
  await withTempDir(async dir => {
    const schema = z.object({ id: z.number(), name: z.string() })
    const storage = new JsonFileStorage({ rootDir: dir, schema, keyToPath: testKeyToPath })

    await storage.set("user:1", { id: 1, name: "John" })
    const user = await storage.get("user:1")
    assert.strictEqual(user?.id, 1)
    assert.strictEqual(user?.name, "John")
  })
})

test("JsonFileStorage throws when a schema rejects the value", async () => {
  await withTempDir(async dir => {
    const schema = z.object({ id: z.number(), name: z.string() })
    const storage = new JsonFileStorage({
      rootDir: dir,
      schema,
      keyToPath: testKeyToPath,
      pathToKey: testPathToKey,
    })
    const filePath = join(dir, testKeyToPath("user:1"))

    await storage.set("user:1", { id: 1, name: "John" })
    await writeJsonFile(filePath, { value: { invalid: "data" } })
    await assert.rejects(() => storage.get("user:1"), z.ZodError)
    await assert.rejects(() => collectValues(storage), z.ZodError)
    await access(filePath)
  })
})

test("JsonFileStorage throws when the entry does not match the schema", async () => {
  await withTempDir(async dir => {
    const storage = new JsonFileStorage({ rootDir: dir, keyToPath: testKeyToPath })
    const missingValue = join(dir, testKeyToPath("missing"))
    const badExpiry = join(dir, testKeyToPath("expiry"))

    await writeJsonFile(missingValue, { nope: true })
    await writeJsonFile(badExpiry, { value: "ok", expiresAt: "tomorrow" })
    await assert.rejects(() => storage.get("missing"), z.ZodError)
    await assert.rejects(() => storage.get("expiry"), z.ZodError)
    await access(missingValue)
    await access(badExpiry)
  })
})

test("JsonFileStorage throws when a file is not JSON", async () => {
  await withTempDir(async dir => {
    const storage = new JsonFileStorage({ rootDir: dir, keyToPath: testKeyToPath })
    const filePath = join(dir, testKeyToPath("bad"))

    await writeFile(filePath, "not-json")
    await assert.rejects(() => storage.get("bad"), SyntaxError)
    await access(filePath)
  })
})

// Helpers

function testKeyToPath(key: string) {
  return `${key}.json`
}

function testPathToKey(relativePath: string) {
  return relativePath.endsWith(".json") ? relativePath.slice(0, -".json".length) : relativePath
}
