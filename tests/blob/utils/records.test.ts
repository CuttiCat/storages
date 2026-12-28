import assert from "node:assert/strict"
import { test } from "node:test"
import { readBlobRecord, writeBlobRecord } from "#/blob/utils/records.ts"
import { readStreamBytes } from "#/internal/streams.ts"

// Constants

const contentType = 'image/png; title="кот"'
const payload = Uint8Array.from([0x00, 0xd8, 0xff])
const createdAt = 1_000
const modifiedAt = 1_000
const expiresAt = 1_050

// Tests

test("writeBlobRecord stores the header, then the body", async () => {
  const encoded = await readStreamBytes(
    writeBlobRecord({
      stream: byteStream(payload, 1).stream,
      createdAt,
      modifiedAt,
      expiresAt,
      contentType,
    })
  )
  const contentTypeBytes = new TextEncoder().encode(contentType)
  const view = new DataView(encoded.buffer, encoded.byteOffset, encoded.byteLength)

  assert.strictEqual(encoded[0], 1)
  assert.strictEqual(view.getBigUint64(1, true), 1_000n)
  assert.strictEqual(view.getBigUint64(9, true), 1_000n)
  assert.strictEqual(view.getBigUint64(17, true), 1_050n)
  assert.strictEqual(view.getUint16(25, true), contentTypeBytes.byteLength)
  assert.deepStrictEqual(encoded.subarray(27, 27 + contentTypeBytes.byteLength), contentTypeBytes)
  assert.deepStrictEqual(encoded.subarray(27 + contentTypeBytes.byteLength), payload)
})

test("readBlobRecord returns the body without reading it up front", async () => {
  const source = byteStream(payload, 2)
  const record = await readBlobRecord(
    writeBlobRecord({
      stream: source.stream,
      createdAt,
      modifiedAt,
      expiresAt,
      contentType,
    })
  )

  assert.strictEqual(source.pulled, 0)
  assert.deepStrictEqual(record, {
    stream: record.stream,
    createdAt,
    modifiedAt,
    expiresAt,
    contentType,
  })
  assert.deepStrictEqual(await readStreamBytes(record.stream), payload)
})

test("readBlobRecord drops a zero expiry and an empty content type", async () => {
  const record = await readBlobRecord(
    writeBlobRecord({
      stream: byteStream(new Uint8Array(), 1).stream,
      createdAt,
      modifiedAt,
    })
  )

  assert.deepStrictEqual(await readStreamBytes(record.stream), new Uint8Array())
  assert.deepStrictEqual(
    { createdAt: record.createdAt, modifiedAt: record.modifiedAt, expiresAt: record.expiresAt },
    { createdAt, modifiedAt, expiresAt: undefined }
  )
  assert.strictEqual(record.contentType, undefined)
})

test("writeBlobRecord rejects a content type longer than 65535 bytes", () => {
  assert.throws(
    () =>
      writeBlobRecord({
        stream: byteStream(Uint8Array.from([1]), 1).stream,
        createdAt,
        modifiedAt,
        contentType: "a".repeat(65_536),
      }),
    /longer than 65535 bytes/
  )
})

test("readBlobRecord rejects a foreign version and a short header", async () => {
  const broken = Uint8Array.from([2, ...new Array(26).fill(0)])
  const foreign = byteStream(broken, 4).stream
  const truncated = byteStream(broken.subarray(0, 10), 3).stream

  await assert.rejects(() => readBlobRecord(foreign), /version 2 is not supported/)
  await assert.rejects(() => readBlobRecord(truncated), /ended early/)
  assert.strictEqual(foreign.locked, false)
  assert.strictEqual(truncated.locked, false)
})

test("cancelling the body releases both streams", async () => {
  const source = byteStream(payload, 2).stream
  const encoded = writeBlobRecord({ stream: source, createdAt, modifiedAt, contentType })
  const record = await readBlobRecord(encoded)

  await record.stream.cancel()
  assert.strictEqual(source.locked, false)
  assert.strictEqual(encoded.locked, false)
  assert.strictEqual(record.stream.locked, false)
})

test("writeBlobRecord throws an invalid timestamp before locking the body", () => {
  const source = byteStream(payload, 1).stream

  assert.throws(
    () =>
      writeBlobRecord({
        stream: source,
        createdAt: Number.NaN,
        modifiedAt,
      }),
    RangeError
  )
  assert.strictEqual(source.locked, false)
})

// Helpers

function byteStream(
  bytes: Uint8Array,
  chunkSize: number
): {
  stream: ReadableStream<Uint8Array>
  pulled: number
} {
  let offset = 0
  let pulled = 0

  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (offset >= bytes.byteLength) {
          controller.close()
          return
        }

        const end = Math.min(offset + chunkSize, bytes.byteLength)

        pulled += end - offset
        controller.enqueue(bytes.subarray(offset, end))
        offset = end

        if (offset >= bytes.byteLength) controller.close()
      },
    },
    { highWaterMark: 0 }
  )

  return {
    stream,
    get pulled() {
      return pulled
    },
  }
}
