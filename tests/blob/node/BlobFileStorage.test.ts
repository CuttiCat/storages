import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { withTempDir } from "@cutticat/fs-extras"
import { BlobFileStorage } from "#/blob/node/BlobFileStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import { assertBlobStorageContract } from "#tests/blob/storage-contract.ts"
import { mustGet } from "#tests/helpers/assertions.ts"
import { collectKeys } from "#tests/helpers/iteration.ts"
import { streamOf } from "#tests/helpers/streams.ts"

// Tests

test("BlobFileStorage satisfies the blob contract", async () => {
  await withTempDir(async dir => {
    await assertBlobStorageContract(new BlobFileStorage({ rootDir: dir }), "BlobFileStorage")
  })
})

test("BlobFileStorage stores bytes, metadata, and a fresh stream on each read", async () => {
  await withTempDir(async dir => {
    let now = 1_000
    const storage = new BlobFileStorage({ rootDir: dir, now: () => now })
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

    const raw = await readFile(join(dir, blobName("photo")))
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    const contentTypeBytes = new TextEncoder().encode('image/png; title="кот"')
    assert.strictEqual(raw[0], 1)
    assert.strictEqual(view.getBigUint64(1, true), 1_000n)
    assert.strictEqual(view.getBigUint64(9, true), 1_000n)
    assert.strictEqual(view.getBigUint64(17, true), 1_050n)
    assert.strictEqual(view.getUint16(25, true), contentTypeBytes.byteLength)
    assert.deepStrictEqual(
      new Uint8Array(raw.subarray(27, 27 + contentTypeBytes.byteLength)),
      contentTypeBytes
    )
    assert.deepStrictEqual(new Uint8Array(raw.subarray(27 + contentTypeBytes.byteLength)), payload)

    now = 1_500
    await storage.set("photo", streamOf(Uint8Array.from([9])))

    const replaced = await storage.head("photo")
    assert.strictEqual(replaced?.size, 1)
    assert.strictEqual(replaced?.contentType, undefined)
    assert.strictEqual(replaced?.createdAt, now)
    assert.strictEqual(replaced?.modifiedAt, now)
  })
})

test("BlobFileStorage drops an expired blob on read and while listing", async () => {
  await withTempDir(async dir => {
    let now = 1_000
    const storage = new BlobFileStorage({ rootDir: dir, now: () => now })

    await storage.set("live", streamOf(Uint8Array.from([1])))
    await storage.set("old", streamOf(Uint8Array.from([2])), { ttl: 100 })
    now = 1_100

    assert.deepStrictEqual(await collectKeys(storage), ["live"])
    await assert.rejects(() => readFile(join(dir, blobName("old"))), { code: "ENOENT" })
    assert.strictEqual(await storage.get("old"), undefined)
    assert.strictEqual(await storage.head("old"), undefined)
  })
})

test("BlobFileStorage leaves a broken record in place", async () => {
  await withTempDir(async dir => {
    const storage = new BlobFileStorage({ rootDir: dir })
    const filePath = join(dir, blobName("photo"))
    const broken = Uint8Array.from([2, ...new Array(26).fill(0)])

    await storage.set("photo", streamOf(Uint8Array.from([1])))
    await writeFile(filePath, broken)

    await assert.rejects(() => storage.get("photo"), /version 2 is not supported/)
    assert.deepStrictEqual(new Uint8Array(await readFile(filePath)), broken)
  })
})

test("BlobFileStorage rejects a content type longer than 65535 bytes", async () => {
  await withTempDir(async dir => {
    const storage = new BlobFileStorage({ rootDir: dir, now: () => 1_000 })

    await storage.set("photo", streamOf(Uint8Array.from([1])), { contentType: "image/png" })
    const raw = await readFile(join(dir, blobName("photo")))

    await assert.rejects(
      () =>
        storage.set("photo", streamOf(Uint8Array.from([2])), { contentType: "a".repeat(65_536) }),
      /longer than 65535 bytes/
    )
    assert.deepStrictEqual(await readFile(join(dir, blobName("photo"))), raw)
    assert.deepStrictEqual(
      await readStreamBytes(await mustGet(storage, "photo")),
      Uint8Array.from([1])
    )
  })
})

test("BlobFileStorage defaults to the blob-file directory name", () => {
  assert.strictEqual(
    BlobFileStorage.defaultRootDir(),
    join(process.cwd(), ".cutticat", "storages", "blob-file")
  )
})

// Helpers

function blobName(key: string): string {
  return BlobFileStorage.defaultKeyToPath(key)
}
