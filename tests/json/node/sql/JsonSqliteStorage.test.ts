import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { z } from "zod"
import { JsonSqliteStorage } from "#/json/node/sql/JsonSqliteStorage.ts"
import { assertJsonStorageContract } from "#tests/json/storage-contract.ts"

test("JsonSqliteStorage satisfies the storage contract", async () => {
  const storage = new JsonSqliteStorage({ database: new DatabaseSync(":memory:") })
  await assertJsonStorageContract(storage, "JsonSqliteStorage")
})

test("JsonSqliteStorage with a schema returns a typed value", async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new JsonSqliteStorage({ database: new DatabaseSync(":memory:"), schema })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("JsonSqliteStorage throws when a schema rejects the value", async () => {
  const database = new DatabaseSync(":memory:")
  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new JsonSqliteStorage({ database, schema })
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
  const database = new DatabaseSync(":memory:")
  const storage = new JsonSqliteStorage({ database })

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
