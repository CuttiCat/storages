import assert from "node:assert"
import { randomUUID } from "node:crypto"
import { after, before, test } from "node:test"
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql"
import { Pool } from "pg"
import { z } from "zod"
import { JsonPgStorage, type JsonPgStorageOptions } from "@/json/node/sql/JsonPgStorage.js"
import { dockerAvailable, skipWithoutDocker } from "@tests/helpers/docker.js"
import { assertJsonStorageContract } from "@tests/json/storage-contract.js"

const skip = await skipWithoutDocker()

let container: StartedPostgreSqlContainer | undefined
let pool: Pool | undefined

before(async () => {
  if (!(await dockerAvailable())) return

  const { PostgreSqlContainer } = await import("@testcontainers/postgresql")

  container = await new PostgreSqlContainer("postgres:16-alpine").start()
  pool = new Pool({
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getPassword(),
    database: container.getDatabase(),
  })
})

after(async () => {
  await pool?.end()
  await container?.stop()
})

function createStorage<ValueType>(
  options: Omit<JsonPgStorageOptions<ValueType>, "pool" | "tableName"> = {}
) {
  assert.ok(pool)

  const tableName = `t_${randomUUID().replaceAll("-", "")}`

  return {
    tableName,
    storage: new JsonPgStorage<ValueType>({ pool, tableName, ...options }),
  }
}

test("JsonPgStorage satisfies the storage contract", { skip }, async () => {
  const { storage } = createStorage()

  await assertJsonStorageContract(storage, "JsonPgStorage")
})

test("JsonPgStorage with a schema returns a typed value", { skip }, async () => {
  const schema = z.object({ id: z.number(), name: z.string() })
  const { storage } = createStorage({ schema })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("JsonPgStorage throws when a schema rejects the value", { skip }, async () => {
  assert.ok(pool)

  const schema = z.object({ id: z.number(), name: z.string() })
  const { storage, tableName } = createStorage({ schema })
  const raw = { invalid: "data" }

  await storage.set("bad", { id: 1, name: "John" })
  await pool.query(`UPDATE "${tableName}" SET value = $1::jsonb WHERE key = $2`, [
    JSON.stringify(raw),
    "bad",
  ])
  await assert.rejects(() => storage.get("bad"), z.ZodError)

  const result = await pool.query<{ value: unknown }>(
    `SELECT value FROM "${tableName}" WHERE key = $1`,
    ["bad"]
  )
  assert.deepStrictEqual(result.rows[0]?.value, raw)
})
