import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, test } from "node:test"
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql"
import { Pool } from "pg"
import { z } from "zod"
import { JsonPgStorage } from "#/json/node/sql/JsonPgStorage.ts"
import { dockerAvailable, skipWithoutDocker } from "#tests/helpers/docker.ts"
import { assertJsonStorageContract } from "#tests/json/storage-contract.ts"

// Constants

const skip = await skipWithoutDocker()

// Variables

let container: StartedPostgreSqlContainer | undefined
let pool: Pool | undefined

// Setup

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

// Tests

test("JsonPgStorage satisfies the storage contract", { skip }, async () => {
  assert.ok(pool)

  const storage = new JsonPgStorage({ pool, tableName: `t_${randomUUID().replaceAll("-", "")}` })

  await assertJsonStorageContract(storage, "JsonPgStorage")
})

test("JsonPgStorage with a schema returns a typed value", { skip }, async () => {
  assert.ok(pool)

  const schema = z.object({ id: z.number(), name: z.string() })
  const storage = new JsonPgStorage({
    pool,
    tableName: `t_${randomUUID().replaceAll("-", "")}`,
    schema,
  })

  await storage.set("user:1", { id: 1, name: "John" })
  const user = await storage.get("user:1")
  assert.strictEqual(user?.id, 1)
  assert.strictEqual(user?.name, "John")
})

test("JsonPgStorage throws when a schema rejects the value", { skip }, async () => {
  assert.ok(pool)

  const schema = z.object({ id: z.number(), name: z.string() })
  const tableName = `t_${randomUUID().replaceAll("-", "")}`
  const storage = new JsonPgStorage({ pool, tableName, schema })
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
