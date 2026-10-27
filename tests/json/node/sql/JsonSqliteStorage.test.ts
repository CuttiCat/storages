import assert from "node:assert"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { z } from "zod"
import {
  JsonSqliteStorage,
  type JsonSqliteStorageOptions,
} from "@/json/node/sql/JsonSqliteStorage.js"
import { assertJsonStorageContract } from "@tests/json/storage-contract.js"

function createStorage<ValueType>(
  options: Omit<JsonSqliteStorageOptions<ValueType>, "database"> = {}
) {
  const database = new DatabaseSync(":memory:")

  return {
    database,
    storage: new JsonSqliteStorage<ValueType>({ database, ...options }),
  }
}

test("JsonSqliteStorage satisfies the storage contract", async () => {
  const { storage } = createStorage()

  await assertJsonStorageContract(storage, "JsonSqliteStorage")
})

test("JsonSqliteStorage with a schema returns a typed value", async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const { storage } = createStorage({ schema })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("JsonSqliteStorage throws when a schema rejects the value", async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const { database, storage } = createStorage({ schema })
  const raw = { invalid: "data" }

  await storage.set("bad", { id: 1, name: "John" })
  database
    .prepare(`UPDATE "${JsonSqliteStorage.defaultTableName}" SET value = ? WHERE key = ?`)
    .run(JSON.stringify(raw), "bad")
  await assert.rejects(() => storage.get("bad"), z.ZodError)

  const row = database
    .prepare(`SELECT value FROM "${JsonSqliteStorage.defaultTableName}" WHERE key = ?`)
    .get("bad") as { value: string }
  assert.deepStrictEqual(JSON.parse(row.value), raw)
})

test("JsonSqliteStorage throws when a value is not JSON", async () => {
  const { database, storage } = createStorage()

  await storage.set("bad", { ok: true })
  database
    .prepare(`UPDATE "${JsonSqliteStorage.defaultTableName}" SET value = ? WHERE key = ?`)
    .run("not-json", "bad")
  await assert.rejects(() => storage.get("bad"), SyntaxError)

  const row = database
    .prepare(`SELECT value FROM "${JsonSqliteStorage.defaultTableName}" WHERE key = ?`)
    .get("bad") as { value: string }
  assert.strictEqual(row.value, "not-json")
})
