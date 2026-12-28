import type { FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicRedisStorage, type BasicRedisStorageOptions } from "#/basic/node/BasicRedisStorage.ts"
import { bytesToStream, readStreamBytes } from "#/internal/streams.ts"
import {
  type BlobRecord,
  readBlobRecord,
  recordBodySize,
  writeBlobRecord,
} from "../utils/records.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "../BlobStorage.ts"

type InputBlobRedisRecord = Omit<BlobRecord, "expiresAt">

type OutputBlobRedisRecord = InputBlobRedisRecord & {
  size: number
}

/**
 * Options of {@link BlobRedisStorage}.
 *
 * Keeps the Redis fields of {@link BasicRedisStorageOptions} except the codecs and `prefix`.
 * `prefix` defaults to {@link BlobRedisStorage.defaultPrefix}.
 */
export type BlobRedisStorageOptions = Simplify<
  Omit<
    BasicRedisStorageOptions<
      ReadableStream<Uint8Array>,
      InputBlobRedisRecord,
      OutputBlobRedisRecord,
      ReadableStream<Uint8Array>,
      BlobStorageSetOptions
    >,
    "toInternal" | "fromInternal" | "serializeInternal" | "deserializeInternal" | "prefix"
  > &
    FullyUndefinable<{
      /**
       * Prepended to every key.
       *
       * Defaults to {@link BlobRedisStorage.defaultPrefix}. An explicit empty prefix makes `clear`
       * match every key. `*`, `?`, `[`, and `\` in the prefix match as those characters.
       */
      prefix: string
      /**
       * Clock in milliseconds.
       *
       * Defaults to `Date.now`. Used for `createdAt` and `modifiedAt`. Expiry is Redis `PX`.
       */
      now: () => number
    }>
>

/**
 * Blob storage in Redis.
 *
 * Each key is one string: the byte record from `writeBlobRecord`. `expiresAt` in that record stays
 * zero. A usable TTL is `SET` with `expiration` type `PX` after the record bytes are ready, so
 * Redis drops the key. A missing key is `undefined`. A decode error throws, and the key stays.
 * `get` returns a new stream over the body. `head` reads the stored record and cancels that
 * stream. `keys` lists the prefix and does not read values. The default prefix is
 * `cutticat:storages:blob-redis:`. An explicit empty prefix makes `clear` match every key.
 */
export class BlobRedisStorage
  extends BasicRedisStorage<
    ReadableStream<Uint8Array>,
    InputBlobRedisRecord,
    OutputBlobRedisRecord,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions
  >
  implements BlobStorage
{
  // Static

  /**
   * Default key prefix.
   *
   * An explicit empty prefix makes `clear` match every key.
   */
  static readonly defaultPrefix: string = BasicRedisStorage.createDefaultPrefix("blob-redis")

  // Constructor

  /**
   * @param options - Client, prefix, and clock.
   * @returns New Redis blob storage.
   */
  constructor({
    client,
    prefix = BlobRedisStorage.defaultPrefix,
    now = Date.now,
  }: Readonly<BlobRedisStorageOptions>) {
    super({
      client,
      prefix,
      toInternal: (stream, options) => {
        const createdAt = now()

        return {
          stream,
          createdAt,
          modifiedAt: createdAt,
          contentType: options?.contentType,
        }
      },
      fromInternal: record => record.stream,
      serializeInternal: async record =>
        Buffer.from(
          await readStreamBytes(
            writeBlobRecord({
              stream: record.stream,
              createdAt: record.createdAt,
              modifiedAt: record.modifiedAt,
              contentType: record.contentType,
            })
          )
        ),
      deserializeInternal: async raw => {
        const bytes = raw instanceof Buffer ? raw : Buffer.from(raw)
        const stream = bytesToStream(bytes)
        const record = await readBlobRecord(stream)
        const size = recordBodySize(bytes.byteLength, record.contentType)

        return {
          stream: record.stream,
          createdAt: record.createdAt,
          modifiedAt: record.modifiedAt,
          ...(record.contentType != null ? { contentType: record.contentType } : {}),
          size,
        }
      },
    })
  }

  // Methods

  /**
   * Returns metadata for `key` without returning the body.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing.
   */
  async head(key: string): Promise<BlobStorageMeta | undefined> {
    const record = await this._getInternal(key)
    if (record == null) return undefined

    const { stream, ...meta } = record
    await stream.cancel()
    return meta
  }
}
