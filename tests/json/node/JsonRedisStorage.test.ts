import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, describe, test } from "node:test"
import type { StartedRedisContainer } from "@testcontainers/redis"
import { createClient, type RedisClientType } from "redis"
import { z } from "zod"
import { JsonRedisStorage } from "#/json/node/JsonRedisStorage.ts"
import { dockerAvailable, skipWithoutDocker } from "#tests/helpers/docker.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"
import { assertJsonStorageContract } from "#tests/json/storage-contract.ts"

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

describe("JsonRedisStorage", { concurrency: false }, () => {
  test("satisfies the storage contract", { skip }, async () => {
    assert.ok(client)

    const storage = new JsonRedisStorage({ client, prefix: `test:${randomUUID()}:` })

    await assertJsonStorageContract(storage, "JsonRedisStorage")
  })

  test("clears only keys with the prefix", { skip }, async () => {
    assert.ok(client)

    const storage = new JsonRedisStorage<string>({ client, prefix: `test:${randomUUID()}:` })

    await storage.set("key1", "value1")
    await storage.set("key2", "value2")
    await client.set("other:key", "other-value")
    await storage.clear()

    assert.strictEqual(await storage.get("key1"), undefined)
    assert.strictEqual(await storage.get("key2"), undefined)
    assert.strictEqual(await client.get("other:key"), "other-value")
    await client.del("other:key")
  })

  test("matches glob characters in the prefix as text", { skip }, async () => {
    assert.ok(client)

    const id = randomUUID()
    const prefix = `glob:${id}:a*b?c[d]\\e:`
    const storage = new JsonRedisStorage<string>({ client, prefix })
    const stranger = `glob:${id}:aXbYcde:stranger`

    await storage.set("mine", "yes")
    await client.set(stranger, "no")

    assert.deepStrictEqual(await collectKeys(storage), ["mine"])
    await storage.clear()

    assert.strictEqual(await storage.get("mine"), undefined)
    assert.strictEqual(await client.get(stranger), "no")
    await client.del(stranger)
  })

  test("with a schema returns a typed value", { skip }, async () => {
    assert.ok(client)

    const schema = z.object({ id: z.number(), name: z.string() })
    const storage = new JsonRedisStorage({
      client,
      prefix: `test:${randomUUID()}:`,
      schema,
    })

    await storage.set("user:1", { id: 1, name: "John" })
    const user = await storage.get("user:1")
    assert.strictEqual(user?.id, 1)
    assert.strictEqual(user?.name, "John")
  })

  test("throws when a schema rejects the value", { skip }, async () => {
    assert.ok(client)

    const schema = z.object({ id: z.number(), name: z.string() })
    const prefix = `test:${randomUUID()}:`
    const storage = new JsonRedisStorage({ client, prefix, schema })
    const raw = JSON.stringify({ invalid: "data" })

    await client.set(`${prefix}bad`, raw)
    await assert.rejects(() => storage.get("bad"), z.ZodError)
    assert.strictEqual(await client.get(`${prefix}bad`), raw)
  })

  test("throws when a value is not JSON", { skip }, async () => {
    assert.ok(client)

    const prefix = `test:${randomUUID()}:`
    const storage = new JsonRedisStorage({ client, prefix })

    await client.set(`${prefix}bad`, "not-json")
    await assert.rejects(() => storage.get("bad"), SyntaxError)
    assert.strictEqual(await client.get(`${prefix}bad`), "not-json")
  })

  test("defaults to the cutticat prefix", { skip }, async () => {
    assert.ok(client)

    const storage = new JsonRedisStorage<string>({ client })

    await storage.set("key1", "value1")
    await client.set("other", "keep")
    await storage.clear()

    assert.strictEqual(await storage.get("key1"), undefined)
    assert.strictEqual(await client.get("cutticat:storages:json-redis:key1"), null)
    assert.strictEqual(await client.get("other"), "keep")
    await client.del("other")
  })
})
