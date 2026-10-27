import assert from "node:assert"
import { randomUUID } from "node:crypto"
import { after, before, describe, test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"
import type { StartedRedisContainer } from "@testcontainers/redis"
import { createClient, RESP_TYPES, type RedisClientType } from "redis"
import { BlobRedisStorage } from "@/blob/node/BlobRedisStorage.js"
import { readStreamBytes } from "@/internal/streams.js"
import { assertBlobStorageContract } from "@tests/blob/storage-contract.js"
import { mustGet } from "@tests/helpers/assertions.js"
import { dockerAvailable, skipWithoutDocker } from "@tests/helpers/docker.js"
import { collectKeys } from "@tests/helpers/iteration.js"
import { streamOf } from "@tests/helpers/streams.js"

const skip = await skipWithoutDocker()

let container: StartedRedisContainer | undefined
let client: RedisClientType | undefined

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

function createStorage(options: { prefix?: string; now?: () => number } = {}) {
  assert.ok(client)

  const prefix = options.prefix ?? `test:${randomUUID()}:`

  return {
    client,
    prefix,
    storage: new BlobRedisStorage({ client, ...options, prefix }),
  }
}

describe("BlobRedisStorage", { concurrency: false }, () => {
  test("satisfies the blob contract", { skip }, async () => {
    const { storage } = createStorage()

    await assertBlobStorageContract(storage, "BlobRedisStorage")
  })

  test("stores bytes, metadata, and a fresh stream on each read", { skip }, async () => {
    let now = 1_000
    const { storage, client: redis, prefix } = createStorage({ now: () => now })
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

    const raw = await readRaw(redis, `${prefix}photo`)
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    const contentTypeBytes = new TextEncoder().encode(contentType)
    assert.equal(raw[0], 1)
    assert.equal(view.getBigUint64(1, true), 1_000n)
    assert.equal(view.getBigUint64(9, true), 1_000n)
    assert.equal(view.getBigUint64(17, true), 0n)
    assert.equal(view.getUint16(25, true), contentTypeBytes.byteLength)
    assert.deepStrictEqual(
      new Uint8Array(raw.subarray(27, 27 + contentTypeBytes.byteLength)),
      contentTypeBytes
    )
    assert.deepStrictEqual(new Uint8Array(raw.subarray(27 + contentTypeBytes.byteLength)), payload)

    const ttl = await redis.pTTL(`${prefix}photo`)
    assert.ok(ttl > 0 && ttl <= 50)

    now = 1_500
    await storage.set("photo", streamOf(Uint8Array.from([9])))

    const replaced = await storage.head("photo")
    assert.equal(replaced?.size, 1)
    assert.equal(replaced?.contentType, undefined)
    assert.equal(replaced?.createdAt, now)
    assert.equal(replaced?.modifiedAt, now)
    assert.equal(await redis.pTTL(`${prefix}photo`), -1)
  })

  test("drops an expired blob on read", { skip }, async () => {
    const { storage } = createStorage({ now: () => 1_000 })

    await storage.set("live", streamOf(Uint8Array.from([1])))
    await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 80 })
    await sleep(150)

    assert.equal(await storage.get("old"), undefined)
    assert.equal(await storage.head("old"), undefined)
    assert.deepStrictEqual(await collectKeys(storage), ["live"])
  })

  test("leaves a broken record in place", { skip }, async () => {
    const { storage, client: redis, prefix } = createStorage()
    const broken = Buffer.from([2, ...new Array(26).fill(0)])
    const fullKey = `${prefix}photo`

    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await redis.set(fullKey, broken)

    await assert.rejects(() => storage.get("photo"), /version 2 is not supported/)
    await assert.rejects(() => storage.head("photo"), /version 2 is not supported/)
    assert.deepStrictEqual(await readRaw(redis, fullKey), broken)
  })

  test("rejects a content type longer than 65535 bytes", { skip }, async () => {
    const { storage, client: redis, prefix } = createStorage({ now: () => 1_000 })
    const fullKey = `${prefix}photo`

    await storage.set("photo", streamOf(Uint8Array.from([1])), { contentType: "image/png" })
    const raw = await readRaw(redis, fullKey)

    await assert.rejects(
      () =>
        storage.set("photo", streamOf(Uint8Array.from([2])), { contentType: "a".repeat(65_536) }),
      /longer than 65535 bytes/
    )
    assert.deepStrictEqual(await readRaw(redis, fullKey), raw)
    assert.deepStrictEqual(
      await readStreamBytes(await mustGet(storage, "photo")),
      Uint8Array.from([1])
    )
  })

  test("clears only keys with the prefix", { skip }, async () => {
    const { storage, client: redis } = createStorage()

    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await redis.set("other:key", "other-value")
    await storage.clear()

    assert.equal(await storage.get("photo"), undefined)
    assert.equal(await redis.get("other:key"), "other-value")
    await redis.del("other:key")
  })

  test("defaults to the blob-redis prefix", { skip }, async () => {
    assert.ok(client)
    assert.equal(BlobRedisStorage.defaultPrefix, "cutticat:storages:blob-redis:")

    const storage = new BlobRedisStorage({ client, now: () => 1_000 })
    const key = randomUUID()

    await storage.set(key, streamOf(Uint8Array.from([1])))
    await client.set("other", "keep")
    assert.equal((await client.exists(`cutticat:storages:blob-redis:${key}`)) > 0, true)
    await storage.clear()

    assert.equal(await storage.get(key), undefined)
    assert.equal(await client.get("other"), "keep")
    await client.del("other")
  })
})

async function readRaw(client: RedisClientType, key: string): Promise<Buffer> {
  const raw = await client.withTypeMapping({ [RESP_TYPES.BLOB_STRING]: Buffer }).get(key)
  assert.ok(raw)
  return raw
}
