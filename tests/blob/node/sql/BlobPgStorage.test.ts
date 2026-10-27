import assert from "node:assert"
import { randomUUID } from "node:crypto"
import { after, before, describe, test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql"
import { Pool } from "pg"
import { BlobPgStorage } from "@/blob/node/sql/BlobPgStorage.js"
import { readStreamBytes } from "@/internal/streams.js"
import { assertBlobStorageContract } from "@tests/blob/storage-contract.js"
import { mustGet } from "@tests/helpers/assertions.js"
import { dockerAvailable, skipWithoutDocker } from "@tests/helpers/docker.js"
import { collectKeys } from "@tests/helpers/iteration.js"
import { streamOf } from "@tests/helpers/streams.js"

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

function createStorage(options: { tableName?: string; now?: () => number } = {}) {
  assert.ok(pool)

  const tableName = options.tableName ?? `t_${randomUUID().replaceAll("-", "")}`

  return {
    pool,
    tableName,
    storage: new BlobPgStorage({ pool, ...options, tableName }),
  }
}

describe("BlobPgStorage", { concurrency: false }, () => {
  test("satisfies the blob contract", { skip }, async () => {
    const { storage } = createStorage()

    await assertBlobStorageContract(storage, "BlobPgStorage")
  })

  test("stores bytes and metadata without packing a byte record", { skip }, async () => {
    let now = 1_000
    const { storage, pool: queryPool, tableName } = createStorage({ now: () => now })
    const payload = Uint8Array.from([0x00, 0xd8, 0xff])
    const contentType = 'image/png; title="кот"'

    const before = Date.now()
    await storage.set("photo", streamOf(payload.subarray(0, 2), payload.subarray(2)), {
      contentType,
      ttl: 50,
    })
    const after = Date.now()

    const head = await storage.head("photo")
    assert.deepStrictEqual(head, {
      size: 3,
      contentType,
      createdAt: now,
      modifiedAt: now,
    })
    assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)
    assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)

    const row = await readRow(queryPool, tableName, "photo")
    assert.deepStrictEqual(row.body, Buffer.from(payload))
    assert.equal(row.content_type, contentType)
    assert.equal(row.created_at.getTime(), now)
    assert.equal(row.modified_at.getTime(), now)
    assert.equal(row.size, 3)
    assert.ok(row.expires_at)
    assert.ok(row.expires_at.getTime() >= before + 50 - 5_000)
    assert.ok(row.expires_at.getTime() <= after + 50 + 5_000)

    now = 1_500
    await storage.set("photo", streamOf(Uint8Array.from([9])))

    const replaced = await storage.head("photo")
    assert.equal(replaced?.size, 1)
    assert.equal(replaced?.contentType, undefined)
    assert.equal(replaced?.createdAt, now)
    assert.equal(replaced?.modifiedAt, now)
    assert.equal((await readRow(queryPool, tableName, "photo")).expires_at, null)
  })

  test("hides an expired blob on read and while listing", { skip }, async () => {
    const { storage, pool: queryPool, tableName } = createStorage({ now: () => 1_000 })

    await storage.set("live", streamOf(Uint8Array.from([1])))
    await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 80 })
    await sleep(150)

    assert.equal(await storage.get("old"), undefined)
    assert.equal(await storage.head("old"), undefined)
    assert.deepStrictEqual(await collectKeys(storage), ["live"])

    const kept = await queryPool.query(
      `SELECT key FROM "${tableName}" WHERE key = $1 AND expires_at <= now()`,
      ["old"]
    )
    assert.equal(kept.rowCount, 1)
  })

  test("clears only rows in its table", { skip }, async () => {
    assert.ok(pool)

    const { storage, tableName } = createStorage()
    const other = `t_${randomUUID().replaceAll("-", "")}`

    await pool.query(`CREATE TABLE "${other}" (key TEXT PRIMARY KEY, note TEXT)`)
    await pool.query(`INSERT INTO "${other}" (key, note) VALUES ($1, $2)`, ["keep", "yes"])
    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await storage.clear()

    assert.equal(await storage.get("photo"), undefined)
    const kept = await pool.query<{ note: string }>(`SELECT note FROM "${other}" WHERE key = $1`, [
      "keep",
    ])
    assert.equal(kept.rows[0]?.note, "yes")
    await pool.query(`DROP TABLE "${other}"`)
    await pool.query(`DROP TABLE "${tableName}"`)
  })

  test("defaults to the pg blob table", { skip }, async () => {
    assert.ok(pool)
    assert.equal(BlobPgStorage.defaultTableName, "cutticat_storages_blob_pg")

    const storage = new BlobPgStorage({ pool, now: () => 1_000 })
    const key = randomUUID()

    await storage.set(key, streamOf(Uint8Array.from([1])))
    assert.equal((await storage.head(key))?.size, 1)
    await storage.delete(key)
  })
})

async function readRow(pool: Pool, tableName: string, key: string) {
  const result = await pool.query<{
    body: Buffer
    content_type: string | null
    created_at: Date
    modified_at: Date
    size: number
    expires_at: Date | null
  }>(
    [
      "SELECT body, content_type, created_at, modified_at, size, expires_at",
      `FROM "${tableName}"`,
      "WHERE key = $1",
    ].join("\n"),
    [key]
  )
  const row = result.rows[0]
  assert.ok(row)
  return row
}
