import assert from "node:assert"
import { readdir, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { test } from "node:test"
import { withTempDir } from "@cutticat/fs-extras"
import { BasicFileStorage } from "@/basic/node/BasicFileStorage.js"
import type { BasicStorageEntry } from "@/basic/utils/entries.js"
import { readStreamBytes } from "@/internal/streams.js"
import { assertBasicStorageContract, stringSamples } from "@tests/basic/storage-contract.js"
import { collectKeys } from "@tests/helpers/iteration.js"

test("BasicFileStorage satisfies the storage contract", async () => {
  await withTempDir(async dir => {
    const storage = new BasicFileStorage<
      string,
      string,
      { value: string; stream: ReadableStream<Uint8Array> },
      string
    >({
      rootDir: dir,
      keyToPath: BasicFileStorage.createDefaultKeyToPath(".json"),
      toInternal: value => value,
      fromInternal: raw => raw.value,
      serializeInternal: entry =>
        JSON.stringify({ value: entry.value, expiresAt: entry.expiresAt }),
      deserializeInternal: async ({ stream }) => {
        const bytes = await readStreamBytes(stream)
        const entry = JSON.parse(Buffer.from(bytes).toString()) as {
          value: string
          expiresAt?: number
        }

        return { value: { value: entry.value, stream }, expiresAt: entry.expiresAt }
      },
    })

    await assertBasicStorageContract(storage, stringSamples, "BasicFileStorage")
  })
})

test("BasicFileStorage drops an expired entry", async () => {
  await withTempDir(async dir => {
    let now = 1_000
    const keyToPath = (key: string) => `${key}.json`
    const storage = new BasicFileStorage<
      string,
      string,
      { value: string; stream: ReadableStream<Uint8Array> },
      string
    >({
      rootDir: dir,
      now: () => now,
      keyToPath,
      toInternal: value => value,
      fromInternal: raw => raw.value,
      serializeInternal: entry => Buffer.from(JSON.stringify(entry)),
      deserializeInternal: async ({ path, stream }) => {
        assert.strictEqual(path, join(dir, keyToPath("key")))
        const bytes = await readStreamBytes(stream)
        const entry = JSON.parse(Buffer.from(bytes).toString()) as BasicStorageEntry<string>

        return { value: { value: entry.value, stream }, expiresAt: entry.expiresAt }
      },
    })

    await storage.set("key", "value", { ttl: 100 })

    const raw = JSON.parse((await readFile(join(dir, keyToPath("key")))).toString()) as {
      value: string
      expiresAt: number
    }

    assert.deepStrictEqual(raw, { value: "value", expiresAt: 1_100 })
    assert.strictEqual(await storage.get("key"), "value")

    now = 1_100
    assert.strictEqual(await storage.get("key"), undefined)
    await assert.rejects(() => readFile(join(dir, keyToPath("key"))), { code: "ENOENT" })
    assert.deepStrictEqual(await collectKeys(storage), [])
    assert.strictEqual(await storage.get("key"), undefined)
  })
})

test("BasicFileStorage skips a file that does not round-trip", async () => {
  await withTempDir(async dir => {
    const storage = openStringFiles(dir, BasicFileStorage.createDefaultKeyToPath(".json"))

    await storage.set("key", "value")
    await writeFile(join(dir, "notes.json"), "stray")

    assert.deepStrictEqual(await collectKeys(storage), ["key"])
  })
})

test("BasicFileStorage rejects a path outside the root", async () => {
  await withTempDir(async dir => {
    const outside = resolve(dir, "..", "outside.txt")
    const absolute = resolve(dir, "..", "absolute-outside.txt")

    const relativeEscape = openStringFiles(dir, () => "../outside.txt")
    await assert.rejects(() => relativeEscape.set("key", "value"), /outside the root directory/)
    await assert.rejects(() => readFile(outside), { code: "ENOENT" })

    const absoluteEscape = openStringFiles(dir, () => absolute)
    await assert.rejects(() => absoluteEscape.set("key", "value"), /outside the root directory/)
    await assert.rejects(() => readFile(absolute), { code: "ENOENT" })

    assert.deepStrictEqual(await readdir(dir), [])
  })
})

test("BasicFileStorage keeps the previous file when a write fails", async () => {
  await withTempDir(async dir => {
    const keyToPath = (key: string) => `${key}.json`
    const storage = openStringFiles(dir, keyToPath)
    await storage.set("key", "value")

    const failing = new BasicFileStorage<
      string,
      string,
      { value: string; stream: ReadableStream<Uint8Array> },
      string
    >({
      rootDir: dir,
      keyToPath,
      toInternal: value => value,
      fromInternal: raw => raw.value,
      serializeInternal: () =>
        new ReadableStream({
          start(controller) {
            controller.error(new Error("boom"))
          },
        }),
      deserializeInternal: async ({ stream }) => {
        const bytes = await readStreamBytes(stream)
        const entry = JSON.parse(Buffer.from(bytes).toString()) as {
          value: string
          expiresAt?: number
        }

        return { value: { value: entry.value, stream }, expiresAt: entry.expiresAt }
      },
    })

    await assert.rejects(() => failing.set("key", "next"), /boom/)
    assert.strictEqual(await storage.get("key"), "value")
    assert.deepStrictEqual(await readdir(dir), ["key.json"])
  })
})

function openStringFiles(dir: string, keyToPath: (key: string) => string) {
  return new BasicFileStorage<
    string,
    string,
    { value: string; stream: ReadableStream<Uint8Array> },
    string
  >({
    rootDir: dir,
    keyToPath,
    toInternal: value => value,
    fromInternal: raw => raw.value,
    serializeInternal: entry => JSON.stringify({ value: entry.value, expiresAt: entry.expiresAt }),
    deserializeInternal: async ({ stream }) => {
      const bytes = await readStreamBytes(stream)
      const entry = JSON.parse(Buffer.from(bytes).toString()) as {
        value: string
        expiresAt?: number
      }

      return { value: { value: entry.value, stream }, expiresAt: entry.expiresAt }
    },
  })
}
