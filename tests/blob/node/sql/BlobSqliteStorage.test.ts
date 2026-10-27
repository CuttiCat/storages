import assert from "node:assert"
import { randomUUID } from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"
import { BlobSqliteStorage } from "@/blob/node/sql/BlobSqliteStorage.js"
import { readStreamBytes } from "@/internal/streams.js"
import { assertBlobStorageContract } from "@tests/blob/storage-contract.js"
import { mustGet } from "@tests/helpers/assertions.js"
import { collectKeys } from "@tests/helpers/iteration.js"
import { streamOf } from "@tests/helpers/streams.js"

function createStorage(options: { tableName?: string; now?: () => number } = {}) {
  const database = new DatabaseSync(":memory:")
  const tableName = options.tableName ?? `t_${randomUUID().replaceAll("-", "")}`

  return {
    database,
    tableName,
    storage: new BlobSqliteStorage({ database, ...options, tableName }),
  }
}

test("BlobSqliteStorage satisfies the blob contract", async () => {
  const { storage } = createStorage()

  await assertBlobStorageContract(storage, "BlobSqliteStorage")
})

test("BlobSqliteStorage stores bytes and metadata", async () => {
  let now = 1_000
  const { storage, database, tableName } = createStorage({ now: () => now })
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
  assert.equal(row.content_type, contentType)
  assert.equal(row.created_at, now)
  assert.equal(row.modified_at, now)
  assert.equal(row.size, 3)
  assert.equal(row.expires_at, now + 50)

  now = 1_500
  await storage.set("photo", streamOf(Uint8Array.from([9])))

  const replaced = await storage.head("photo")
  assert.equal(replaced?.size, 1)
  assert.equal(replaced?.contentType, undefined)
  assert.equal(replaced?.createdAt, now)
  assert.equal(replaced?.modifiedAt, now)
  assert.equal(readRow(database, tableName, "photo").expires_at, null)
})

test("BlobSqliteStorage hides an expired blob on read and while listing", async () => {
  let now = 1_000
  const { storage, database, tableName } = createStorage({ now: () => now })

  await storage.set("live", streamOf(Uint8Array.from([1])))
  await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 80 })

  now = 1_200

  assert.equal(await storage.get("old"), undefined)
  assert.equal(await storage.head("old"), undefined)
  assert.deepStrictEqual(await collectKeys(storage), ["live"])
  assert.equal(readRow(database, tableName, "old").expires_at, 1_080)
})

test("BlobSqliteStorage clears only rows in its table", async () => {
  const { storage, database, tableName } = createStorage()
  const other = `t_${randomUUID().replaceAll("-", "")}`

  database.exec(`CREATE TABLE "${other}" (key TEXT PRIMARY KEY, note TEXT)`)
  database.prepare(`INSERT INTO "${other}" (key, note) VALUES (?, ?)`).run("keep", "yes")
  await storage.set("photo", streamOf(Uint8Array.from([1])))
  await storage.clear()

  assert.equal(await storage.get("photo"), undefined)
  const kept = database.prepare(`SELECT note FROM "${other}" WHERE key = ?`).get("keep") as {
    note: string
  }
  assert.equal(kept.note, "yes")
  database.exec(`DROP TABLE "${other}"`)
  database.exec(`DROP TABLE "${tableName}"`)
})

test("BlobSqliteStorage defaults to the sqlite blob table", async () => {
  assert.equal(BlobSqliteStorage.defaultTableName, "cutticat_storages_blob_sqlite")

  const database = new DatabaseSync(":memory:")
  const storage = new BlobSqliteStorage({ database, now: () => 1_000 })
  const key = randomUUID()

  await storage.set(key, streamOf(Uint8Array.from([1])))
  assert.equal((await storage.head(key))?.size, 1)
  await storage.delete(key)
})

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
