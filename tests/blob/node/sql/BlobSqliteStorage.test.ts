import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { BlobSqliteStorage } from "#/blob/node/sql/BlobSqliteStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import { assertBlobStorageContract } from "#tests/blob/storage-contract.ts"
import { mustGet } from "#tests/helpers/assertions.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"
import { streamOf } from "#tests/helpers/streams.ts"

// Tests

test("BlobSqliteStorage satisfies the blob contract", async () => {
  const database = new DatabaseSync(":memory:")
  const storage = new BlobSqliteStorage({
    database,
    tableName: `t_${randomUUID().replaceAll("-", "")}`,
  })

  await assertBlobStorageContract(storage, "BlobSqliteStorage")
})

test("BlobSqliteStorage stores bytes and metadata", async () => {
  let now = 1_000
  const database = new DatabaseSync(":memory:")
  const tableName = `t_${randomUUID().replaceAll("-", "")}`
  const storage = new BlobSqliteStorage({ database, tableName, now: () => now })
  const payload = Uint8Array.from([0x00, 0xd8, 0xff])
  const contentType = 'image/png; title="кот"'

  await storage.set("photo", streamOf(payload.subarray(0, 2), payload.subarray(2)), {
    contentType,
    ttl: 50,
  })

  const head = await storage.head("photo")
  assert.deepStrictEqual(head, {
    size: 3,
    contentType,
    createdAt: now,
    modifiedAt: now,
  })
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)

  const row = readRow(database, tableName, "photo")
  assert.deepStrictEqual(row.body, payload)
  assert.strictEqual(row.content_type, contentType)
  assert.strictEqual(row.created_at, now)
  assert.strictEqual(row.modified_at, now)
  assert.strictEqual(row.size, 3)
  assert.strictEqual(row.expires_at, now + 50)

  now = 1_500
  await storage.set("photo", streamOf(Uint8Array.from([9])))

  const replaced = await storage.head("photo")
  assert.strictEqual(replaced?.size, 1)
  assert.strictEqual(replaced?.contentType, undefined)
  assert.strictEqual(replaced?.createdAt, now)
  assert.strictEqual(replaced?.modifiedAt, now)
  assert.strictEqual(readRow(database, tableName, "photo").expires_at, null)
})

test("BlobSqliteStorage hides an expired blob on read and while listing", async () => {
  let now = 1_000
  const database = new DatabaseSync(":memory:")
  const tableName = `t_${randomUUID().replaceAll("-", "")}`
  const storage = new BlobSqliteStorage({ database, tableName, now: () => now })

  await storage.set("live", streamOf(Uint8Array.from([1])))
  await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 80 })

  now = 1_200

  assert.strictEqual(await storage.get("old"), undefined)
  assert.strictEqual(await storage.head("old"), undefined)
  assert.deepStrictEqual(await collectKeys(storage), ["live"])
  assert.strictEqual(readRow(database, tableName, "old").expires_at, 1_080)
})

test("BlobSqliteStorage clears only rows in its table", async () => {
  const database = new DatabaseSync(":memory:")
  const tableName = `t_${randomUUID().replaceAll("-", "")}`
  const storage = new BlobSqliteStorage({ database, tableName })
  const other = `t_${randomUUID().replaceAll("-", "")}`

  database.exec(`CREATE TABLE "${other}" (key TEXT PRIMARY KEY, note TEXT)`)
  database.prepare(`INSERT INTO "${other}" (key, note) VALUES (?, ?)`).run("keep", "yes")
  await storage.set("photo", streamOf(Uint8Array.from([1])))
  await storage.clear()

  assert.strictEqual(await storage.get("photo"), undefined)
  const kept = database.prepare(`SELECT note FROM "${other}" WHERE key = ?`).get("keep") as {
    note: string
  }
  assert.strictEqual(kept.note, "yes")
  database.exec(`DROP TABLE "${other}"`)
  database.exec(`DROP TABLE "${tableName}"`)
})

test("BlobSqliteStorage defaults to the sqlite blob table", async () => {
  assert.strictEqual(BlobSqliteStorage.defaultTableName, "cutticat_storages_blob_sqlite")

  const database = new DatabaseSync(":memory:")
  const storage = new BlobSqliteStorage({ database, now: () => 1_000 })
  const key = randomUUID()

  await storage.set(key, streamOf(Uint8Array.from([1])))
  assert.strictEqual((await storage.head(key))?.size, 1)
  await storage.delete(key)
})

// Helpers

function readRow(database: DatabaseSync, tableName: string, key: string) {
  const row = database
    .prepare(
      [
        "SELECT body, content_type, created_at, modified_at, size, expires_at",
        `FROM "${tableName}"`,
        "WHERE key = ?",
      ].join("\n")
    )
    .get(key) as {
    body: Uint8Array
    content_type: string | null
    created_at: number
    modified_at: number
    size: number
    expires_at: number | null
  }

  assert.ok(row)
  return row
}
