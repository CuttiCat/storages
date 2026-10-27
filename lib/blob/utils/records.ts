import type { DeepReadonly, FullyUndefinable } from "@cutticat/types"

/*
 * Record layout, little-endian. expiresAt is zero when the value is kept.
 * contentType is UTF-8. data is the rest of the stream.
 *
 *    0  u8     version
 *    1  u64    createdAt
 *    9  u64    modifiedAt
 *   17  u64    expiresAt
 *   25  u16    contentTypeLength
 *   27  utf8   contentType
 *       bytes  data
 */

// Constants

// - Magic numbers

const version = 1
const maxContentTypeBytes = 0xffff

// - Sizes and offsets

// -- Fields

const versionOffset = 0
const versionSize = 1

const createdAtOffset = versionOffset + versionSize
const createdAtSize = 8

const modifiedAtOffset = createdAtOffset + createdAtSize
const modifiedAtSize = 8

const expiresAtOffset = modifiedAtOffset + modifiedAtSize
const expiresAtSize = 8

const contentTypeLengthOffset = expiresAtOffset + expiresAtSize
const contentTypeLengthSize = 2

const contentTypeOffset = contentTypeLengthOffset + contentTypeLengthSize

// - Codecs

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder("utf-8", { fatal: true })

// Types

/**
 * One blob record.
 *
 * `stream` is the body. `expiresAt` is omitted when the value is kept. `contentType` is omitted
 * when the record has none.
 */
export type BlobRecord = {
  /** Body bytes. */
  stream: ReadableStream<Uint8Array>
  /** Creation time in milliseconds. */
  createdAt: number
  /** Modification time in milliseconds. */
  modifiedAt: number
} & FullyUndefinable<{
  /** Expiry time in milliseconds. */
  expiresAt: number
  /** Media type stored with the body. */
  contentType: string
}>

// Functions

/**
 * Returns the size of the body in a blob record.
 *
 * @param totalSize - Total size of the record.
 * @param contentType - Content type.
 * @returns Size of the body.
 */
export function recordBodySize(totalSize: number, contentType: string | undefined): number {
  return (
    totalSize -
    contentTypeOffset -
    (contentType != null ? textEncoder.encode(contentType).byteLength : 0)
  )
}

/**
 * Reads one blob record from a byte stream.
 *
 * The fixed prefix and the content type are consumed here. The returned stream is the body, and
 * it stays idle until something pulls it.
 *
 * @param stream - Record bytes.
 * @returns The record. `expiresAt` and `contentType` are omitted when the record has none.
 * @throws {Error} When the version is not supported.
 * @throws {RangeError} When the stream ends before the header and the content type.
 * @throws {TypeError} When the content type is not UTF-8.
 */
export async function readBlobRecord(stream: ReadableStream<Uint8Array>): Promise<BlobRecord> {
  const reader = stream.getReader()
  let pending: Uint8Array = new Uint8Array()

  try {
    const header = await take(contentTypeOffset)
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
    const recordVersion = view.getUint8(versionOffset)
    if (recordVersion !== version) {
      throw new Error(`Blob record version ${recordVersion} is not supported`)
    }

    const createdAt = Number(view.getBigUint64(createdAtOffset, true))
    const modifiedAt = Number(view.getBigUint64(modifiedAtOffset, true))
    const expiresAt = Number(view.getBigUint64(expiresAtOffset, true))
    const contentTypeLength = view.getUint16(contentTypeLengthOffset, true)
    const contentType =
      contentTypeLength === 0 ? "" : textDecoder.decode(await take(contentTypeLength))

    return {
      stream: bodyStream(),
      createdAt,
      modifiedAt,
      ...(expiresAt === 0 ? {} : { expiresAt }),
      ...(contentType.length > 0 ? { contentType } : {}),
    }
  } catch (error) {
    await cancelReader(reader, error)
    throw error
  }

  async function take(count: number): Promise<Uint8Array<ArrayBuffer>> {
    while (pending.byteLength < count) {
      const next = await reader.read()
      if (next.done) throw new RangeError("Blob record ended early")
      pending = concat(pending, next.value)
    }

    const out = new Uint8Array(pending.subarray(0, count))
    pending = pending.subarray(count)
    return out
  }

  function bodyStream(): ReadableStream<Uint8Array> {
    return new ReadableStream(
      {
        async pull(controller) {
          try {
            if (pending.byteLength > 0) {
              const chunk = new Uint8Array(pending)
              pending = new Uint8Array()
              controller.enqueue(chunk)
              return
            }

            const next = await reader.read()
            if (next.done) {
              controller.close()
              reader.releaseLock()
              return
            }

            controller.enqueue(next.value)
          } catch (error) {
            controller.error(error)
            reader.releaseLock()
          }
        },

        cancel(reason) {
          return cancelReader(reader, reason)
        },
      },
      { highWaterMark: 0 }
    )
  }
}

/**
 * Writes one blob record as a byte stream.
 *
 * The first chunk is the header and the content type. Later chunks are the body, untouched.
 * `expiresAt` is stored as zero when it is omitted. A content type longer than 65535 bytes and a
 * timestamp that is not a finite integer are rejected before the stream is returned.
 *
 * @param record - Body, timestamps, and optional content type.
 * @returns Record bytes.
 * @throws {Error} When the content type is longer than 65535 bytes.
 * @throws {RangeError} When a timestamp is not a finite integer.
 */
export function writeBlobRecord({
  stream,
  createdAt,
  modifiedAt,
  expiresAt,
  contentType = "",
}: DeepReadonly<BlobRecord, ReadableStream<Uint8Array>>): ReadableStream<Uint8Array> {
  const encodedContentType = textEncoder.encode(contentType)
  if (encodedContentType.byteLength > maxContentTypeBytes) {
    throw new Error("Blob record content type is longer than 65535 bytes")
  }

  const buffer = new ArrayBuffer(contentTypeOffset + encodedContentType.byteLength)
  const view = new DataView(buffer)
  view.setUint8(versionOffset, version)
  view.setBigUint64(createdAtOffset, BigInt(createdAt), true)
  view.setBigUint64(modifiedAtOffset, BigInt(modifiedAt), true)
  view.setBigUint64(expiresAtOffset, BigInt(expiresAt ?? 0), true)
  view.setUint16(contentTypeLengthOffset, encodedContentType.byteLength, true)

  const header = new Uint8Array(buffer)
  header.set(encodedContentType, contentTypeOffset)

  const reader = stream.getReader()

  return new ReadableStream(
    {
      start(controller) {
        controller.enqueue(header)
      },

      async pull(controller) {
        try {
          const { done, value } = await reader.read()

          if (done) {
            controller.close()
            reader.releaseLock()
            return
          }

          controller.enqueue(value)
        } catch (error) {
          controller.error(error)
          reader.releaseLock()
        }
      },

      cancel(reason) {
        return cancelReader(reader, reason)
      },
    },
    { highWaterMark: 0 }
  )
}

async function cancelReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  reason?: unknown
): Promise<void> {
  try {
    await reader.cancel(reason)
  } catch {
    // The caller's error stays. Cancelling a released reader throws.
  }

  reader.releaseLock()
}

function concat(left: Uint8Array, right: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(left.byteLength + right.byteLength)
  out.set(left, 0)
  out.set(right, left.byteLength)
  return out
}
