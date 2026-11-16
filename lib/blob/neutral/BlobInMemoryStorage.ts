import type { FullyUndefinable, Simplify } from "@cutticat/types"
import {
  BasicInMemoryStorage,
  type BasicInMemoryStorageOptions,
} from "#/basic/neutral/BasicInMemoryStorage.ts"
import { bytesToStream, readStreamBytes } from "#/internal/streams.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "../BlobStorage.ts"

/** Bytes and metadata kept for one key. */
type BlobInMemoryRecord = {
  bytes: Uint8Array<ArrayBuffer>
  createdAt: number
  modifiedAt: number
} & FullyUndefinable<{
  contentType: string
}>

/**
 * Options of {@link BlobInMemoryStorage}.
 *
 * Keeps the memory fields of {@link BasicInMemoryStorageOptions} except the codecs.
 */
export type BlobInMemoryStorageOptions = Simplify<
  Omit<
    BasicInMemoryStorageOptions<
      ReadableStream<Uint8Array>,
      BlobInMemoryRecord,
      ReadableStream<Uint8Array>,
      BlobStorageSetOptions
    >,
    "toInternal" | "fromInternal"
  > &
    FullyUndefinable<{
      /**
       * Clock in milliseconds.
       *
       * Defaults to `Date.now`. Used for `createdAt` and `modifiedAt`.
       */
      now: () => number
    }>
>

/**
 * Blob storage in memory.
 *
 * `set` reads the stream into bytes before the TTL timer starts. Each `get` returns a new stream
 * over those bytes. `head` reports the size and the timestamps of that `set`. A later
 * `set` replaces `createdAt` as well as `modifiedAt`. A usable TTL is a timer. `get` does not read
 * the deadline again. In Node.js the timer does not keep the process alive. The runtime clamps a
 * delay above 2^31−1 ms (about 24.8 days).
 */
export class BlobInMemoryStorage
  extends BasicInMemoryStorage<
    ReadableStream<Uint8Array>,
    BlobInMemoryRecord,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions
  >
  implements BlobStorage
{
  // Constructor

  /**
   * @param options - Clock for `createdAt` and `modifiedAt`. Defaults to an empty object.
   * @returns New in-memory blob storage.
   */
  constructor({ now = Date.now }: Readonly<BlobInMemoryStorageOptions> = {}) {
    super({
      toInternal: async (stream, options) => {
        const bytes = await readStreamBytes(stream)
        const createdAt = now()

        return {
          bytes,
          createdAt,
          modifiedAt: createdAt,
          contentType: options?.contentType,
        }
      },
      fromInternal: record => bytesToStream(record.bytes),
    })
  }

  // Methods

  /**
   * Returns metadata for `key` without opening the body.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing.
   */
  async head(key: string): Promise<BlobStorageMeta | undefined> {
    const record = this._getInternal(key)
    if (record == null) return undefined

    return {
      size: record.bytes.byteLength,
      createdAt: record.createdAt,
      modifiedAt: record.modifiedAt,
      contentType: record.contentType,
    }
  }
}
