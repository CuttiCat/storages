import assert from "node:assert"
import { test } from "node:test"
import { fromCodeUnits, toCodeUnits } from "@cutticat/code-units"
import { BlobWebStorage } from "@/blob/browser/BlobWebStorage.js"
import { readStreamBytes } from "@/internal/streams.js"
import { assertBlobStorageContract } from "@tests/blob/storage-contract.js"
import { FakeWebStorage } from "@tests/fakes/FakeWebStorage.js"
import { mustGet } from "@tests/helpers/assertions.js"
import { collectKeys } from "@tests/helpers/iteration.js"
import { streamOf } from "@tests/helpers/streams.js"

test("BlobWebStorage satisfies the blob contract", async () => {
  const storage = new BlobWebStorage({ webStorage: new FakeWebStorage(), prefix: "app:" })

  await assertBlobStorageContract(storage, "BlobWebStorage")
})

test("BlobWebStorage stores bytes, metadata, and a fresh stream on each read", async () => {
  let now = 1_000
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store, prefix: "app:", now: () => now })
  const payload = Uint8Array.from([0x00, 0xd8, 0xff])

  await storage.set("photo", streamOf(payload.subarray(0, 2), payload.subarray(2)), {
    contentType: 'image/png; title="кот"',
    ttl: 50,
  })

  const head = await storage.head("photo")
  assert.deepStrictEqual(head, {
    size: 3,
    contentType: 'image/png; title="кот"',
    createdAt: now,
    modifiedAt: now,
  })
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "photo")), payload)

  const raw = store.getItem("app:photo")
  assert.ok(raw)
  const bytes = recordBytes(raw)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const contentTypeBytes = new TextEncoder().encode('image/png; title="кот"')
  assert.equal(bytes[0], 1)
  assert.equal(view.getBigUint64(1, true), 1_000n)
  assert.equal(view.getBigUint64(9, true), 1_000n)
  assert.equal(view.getBigUint64(17, true), 1_050n)
  assert.equal(view.getUint16(25, true), contentTypeBytes.byteLength)
  assert.deepStrictEqual(bytes.subarray(27, 27 + contentTypeBytes.byteLength), contentTypeBytes)
  assert.deepStrictEqual(bytes.subarray(27 + contentTypeBytes.byteLength), payload)

  now = 1_500
  await storage.set("photo", streamOf(Uint8Array.from([9])))

  const replaced = await storage.head("photo")
  assert.equal(replaced?.size, 1)
  assert.equal(replaced?.contentType, undefined)
  assert.equal(replaced?.createdAt, now)
  assert.equal(replaced?.modifiedAt, now)
})

test("BlobWebStorage keeps an empty body and an odd-sized record", async () => {
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store, prefix: "app:", now: () => 1_000 })

  assert.equal(await storage.head("missing"), undefined)

  await storage.set("empty", streamOf())
  const raw = store.getItem("app:empty")
  assert.ok(raw)
  assert.equal(raw.length, 17)

  const head = await storage.head("empty")
  assert.equal(head?.size, 0)
  assert.equal(head?.contentType, undefined)
  assert.deepStrictEqual(await readStreamBytes(await mustGet(storage, "empty")), new Uint8Array())
})

test("BlobWebStorage drops an expired blob on read and while listing", async () => {
  let now = 1_000
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store, prefix: "app:", now: () => now })

  await storage.set("live", streamOf(Uint8Array.from([1])))
  await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 100 })
  store.setItem("other", "keep")
  now = 1_100

  assert.deepStrictEqual(await collectKeys(storage), ["live"])
  assert.equal(store.getItem("app:old"), null)
  assert.equal(store.getItem("other"), "keep")
  assert.equal(await storage.get("old"), undefined)
  assert.equal(await storage.head("old"), undefined)
})

test("BlobWebStorage leaves a broken record in place", async () => {
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store, prefix: "app:" })
  const broken = packedRecord(Uint8Array.of(2, ...new Array(26).fill(0)))

  store.setItem("app:photo", broken)

  await assert.rejects(() => storage.get("photo"), /version 2 is not supported/)
  assert.equal(store.getItem("app:photo"), broken)
})

test("BlobWebStorage rejects a content type longer than 65535 bytes", async () => {
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store, prefix: "app:", now: () => 1_000 })

  await storage.set("photo", streamOf(Uint8Array.from([1])), { contentType: "image/png" })
  const raw = store.getItem("app:photo")

  await assert.rejects(
    () => storage.set("photo", streamOf(Uint8Array.from([2])), { contentType: "a".repeat(65_536) }),
    /longer than 65535 bytes/
  )
  assert.equal(store.getItem("app:photo"), raw)
  assert.deepStrictEqual(
    await readStreamBytes(await mustGet(storage, "photo")),
    Uint8Array.from([1])
  )

  const maxType = "b".repeat(65_535)
  await storage.set("photo", streamOf(Uint8Array.from([3])), { contentType: maxType })
  assert.equal((await storage.head("photo"))?.contentType, maxType)
})

test("BlobWebStorage defaults to the cutticat prefix and clears only those keys", async () => {
  const store = new FakeWebStorage()
  const storage = new BlobWebStorage({ webStorage: store })

  await storage.set("photo", streamOf(Uint8Array.from([1])))
  store.setItem("other", "keep")
  assert.ok(store.getItem("cutticat:storages:blob-web:photo"))

  await storage.clear()

  assert.equal(await storage.get("photo"), undefined)
  assert.equal(store.getItem("other"), "keep")
})

function recordBytes(value: string): Uint8Array {
  const separatorAt = value.indexOf(":")
  const length = Number(value.slice(0, separatorAt))
  return fromCodeUnits(value.slice(separatorAt + 1), length)
}

function packedRecord(record: Uint8Array): string {
  return `${record.byteLength}:${toCodeUnits(record)}`
}
