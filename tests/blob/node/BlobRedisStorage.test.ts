import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, describe, test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"
import type { StartedRedisContainer } from "@testcontainers/redis"
import { createClient, RESP_TYPES, type RedisClientType } from "redis"
import { BlobRedisStorage } from "#/blob/node/BlobRedisStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import { assertBlobStorageContract } from "#tests/blob/storage-contract.ts"
import { mustGet } from "#tests/helpers/assertions.ts"
import { dockerAvailable, skipWithoutDocker } from "#tests/helpers/docker.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"
import { streamOf } from "#tests/helpers/streams.ts"

// Constants

const skip = await skipWithoutDocker()

// Variables

let container: StartedRedisContainer | undefined
let client: RedisClientType | undefined

// Setup

before(async () => {
  if (!(await dockerAvailable())) return

  const { RedisContainer } = await import("@testcontainers/redis")

  container = await new RedisContainer("redis:7-alpine").start()
  client = createClient({ url: container.getConnectionUrl() })
  await client.connect()
})

after(async () => {
  await client?.quit()
  await container?.stop()
})

// Tests

describe("BlobRedisStorage", { concurrency: false }, () => {
  test("satisfies the blob contract", { skip }, async () => {
    assert.ok(client)

    const storage = new BlobRedisStorage({ client, prefix: `test:${randomUUID()}:` })

    await assertBlobStorageContract(storage, "BlobRedisStorage")
  })

  test("stores bytes, metadata, and a fresh stream on each read", { skip }, async () => {
    assert.ok(client)

    let now = 1_000
    const prefix = `test:${randomUUID()}:`
    const storage = new BlobRedisStorage({ client, prefix, now: () => now })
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

    const raw = await readRaw(client, `${prefix}photo`)
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    const contentTypeBytes = new TextEncoder().encode(contentType)
    assert.strictEqual(raw[0], 1)
    assert.strictEqual(view.getBigUint64(1, true), 1_000n)
    assert.strictEqual(view.getBigUint64(9, true), 1_000n)
    assert.strictEqual(view.getBigUint64(17, true), 0n)
    assert.strictEqual(view.getUint16(25, true), contentTypeBytes.byteLength)
    assert.deepStrictEqual(
      new Uint8Array(raw.subarray(27, 27 + contentTypeBytes.byteLength)),
      contentTypeBytes
    )
    assert.deepStrictEqual(new Uint8Array(raw.subarray(27 + contentTypeBytes.byteLength)), payload)

    const ttl = await client.pTTL(`${prefix}photo`)
    assert.ok(ttl > 0 && ttl <= 50)

    now = 1_500
    await storage.set("photo", streamOf(Uint8Array.from([9])))

    const replaced = await storage.head("photo")
    assert.strictEqual(replaced?.size, 1)
    assert.strictEqual(replaced?.contentType, undefined)
    assert.strictEqual(replaced?.createdAt, now)
    assert.strictEqual(replaced?.modifiedAt, now)
    assert.strictEqual(await client.pTTL(`${prefix}photo`), -1)
  })

  test("drops an expired blob on read", { skip }, async () => {
    assert.ok(client)

    const storage = new BlobRedisStorage({
      client,
      prefix: `test:${randomUUID()}:`,
      now: () => 1_000,
    })

    await storage.set("live", streamOf(Uint8Array.from([1])))
    await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 80 })
    await sleep(150)

    assert.strictEqual(await storage.get("old"), undefined)
    assert.strictEqual(await storage.head("old"), undefined)
    assert.deepStrictEqual(await collectKeys(storage), ["live"])
  })

  test("leaves a broken record in place", { skip }, async () => {
    assert.ok(client)

    const prefix = `test:${randomUUID()}:`
    const storage = new BlobRedisStorage({ client, prefix })
    const broken = Buffer.from([2, ...new Array(26).fill(0)])
    const fullKey = `${prefix}photo`

    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await client.set(fullKey, broken)

    await assert.rejects(() => storage.get("photo"), /version 2 is not supported/)
    await assert.rejects(() => storage.head("photo"), /version 2 is not supported/)
    assert.deepStrictEqual(await readRaw(client, fullKey), broken)
  })

  test("rejects a content type longer than 65535 bytes", { skip }, async () => {
    assert.ok(client)

    const prefix = `test:${randomUUID()}:`
    const storage = new BlobRedisStorage({ client, prefix, now: () => 1_000 })
    const fullKey = `${prefix}photo`

    await storage.set("photo", streamOf(Uint8Array.from([1])), { contentType: "image/png" })
    const raw = await readRaw(client, fullKey)

    await assert.rejects(
      () =>
        storage.set("photo", streamOf(Uint8Array.from([2])), { contentType: "a".repeat(65_536) }),
      /longer than 65535 bytes/
    )
    assert.deepStrictEqual(await readRaw(client, fullKey), raw)
    assert.deepStrictEqual(
      await readStreamBytes(await mustGet(storage, "photo")),
      Uint8Array.from([1])
    )
  })

  test("clears only keys with the prefix", { skip }, async () => {
    assert.ok(client)

    const storage = new BlobRedisStorage({ client, prefix: `test:${randomUUID()}:` })

    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await client.set("other:key", "other-value")
    await storage.clear()

    assert.strictEqual(await storage.get("photo"), undefined)
    assert.strictEqual(await client.get("other:key"), "other-value")
    await client.del("other:key")
  })

  test("defaults to the blob-redis prefix", { skip }, async () => {
    assert.ok(client)
    assert.strictEqual(BlobRedisStorage.defaultPrefix, "cutticat:storages:blob-redis:")

    const storage = new BlobRedisStorage({ client, now: () => 1_000 })
    const key = randomUUID()

    await storage.set(key, streamOf(Uint8Array.from([1])))
    await client.set("other", "keep")
    assert.strictEqual((await client.exists(`cutticat:storages:blob-redis:${key}`)) > 0, true)
    await storage.clear()

    assert.strictEqual(await storage.get(key), undefined)
    assert.strictEqual(await client.get("other"), "keep")
    await client.del("other")
  })
})

// Helpers

async function readRaw(client: RedisClientType, key: string): Promise<Buffer> {
  const raw = await client.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer }).get(key)
  assert.ok(raw)
  return raw
}
