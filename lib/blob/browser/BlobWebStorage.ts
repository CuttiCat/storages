import { fromCodeUnitsStream, toCodeUnits } from "@cutticat/code-units"
import type { FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicWebStorage, type BasicWebStorageOptions } from "#/basic/browser/BasicWebStorage.ts"
import { readStreamBytes } from "#/internal/streams.ts"
import {
  readBlobRecord,
  recordBodySize,
  writeBlobRecord,
  type BlobRecord,
} from "../utils/records.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "../BlobStorage.ts"

type InputBlobWebRecord = Omit<BlobRecord, "expiresAt">

type OutputBlobWebRecord = InputBlobWebRecord & {
  size: number
}

/**
 * Options of {@link BlobWebStorage}.
 *
 * Keeps the browser fields of {@link BasicWebStorageOptions} except the codecs, `prefix`, and
 * `now`. `prefix` defaults to {@link BlobWebStorage.defaultPrefix}.
 */
export type BlobWebStorageOptions = Simplify<
  Omit<
    BasicWebStorageOptions<
      ReadableStream<Uint8Array>,
      InputBlobWebRecord,
      OutputBlobWebRecord,
      ReadableStream<Uint8Array>,
      BlobStorageSetOptions
    >,
    "toInternal" | "fromInternal" | "serializeInternal" | "deserializeInternal" | "prefix" | "now"
  > &
    FullyUndefinable<{
      /**
       * Prepended to every key.
       *
       * Defaults to {@link BlobWebStorage.defaultPrefix}. An explicit empty prefix makes `clear`
       * wipe the whole storage.
       */
      prefix: string
      /**
       * Clock in milliseconds.
       *
       * Defaults to `Date.now`. Used for `createdAt`, `modifiedAt`, and expiry.
       */
      now: () => number
    }>
>

/**
 * Blob storage in a browser `Storage`.
 *
 * The stored string is the record's byte length, a colon, then those bytes from `writeBlobRecord`
 * packed two bytes per UTF-16 code unit. `fromCodeUnitsStream` takes that length, so a trailing
 * zero from an odd record stays out of the body. A decode error throws, and the string stays. An
 * expired entry is deleted on read. The default prefix is `cutticat:storages:blob-web:`. An
 * explicit empty prefix makes `clear` wipe the whole storage.
 */
export class BlobWebStorage
  extends BasicWebStorage<
    ReadableStream<Uint8Array>,
    InputBlobWebRecord,
    OutputBlobWebRecord,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions
  >
  implements BlobStorage
{
  // Static

  /**
   * Default key prefix.
   *
   * An explicit empty prefix makes `clear` wipe the whole storage.
   */
  static readonly defaultPrefix: string = BasicWebStorage.createDefaultPrefix("blob-web")

  // Constructor

  /**
   * @param options - Storage, prefix, and clock. Defaults to an empty object.
   * @returns New browser blob storage.
   */
  constructor({
    webStorage,
    prefix = BlobWebStorage.defaultPrefix,
    now = Date.now,
  }: Readonly<BlobWebStorageOptions> = {}) {
    super({
      webStorage,
      prefix,
      now,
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
      serializeInternal: async entry => {
        const bytes = await readStreamBytes(
          writeBlobRecord({
            stream: entry.value.stream,
            createdAt: entry.value.createdAt,
            modifiedAt: entry.value.modifiedAt,
            contentType: entry.value.contentType,
            expiresAt: entry.expiresAt,
          })
        )

        return `${bytes.byteLength}:${toCodeUnits(bytes)}`
      },
      deserializeInternal: async raw => {
        const separatorIndex = raw.indexOf(":")
        if (separatorIndex < 0) {
          throw new RangeError("Blob web record ended early")
        }

        const totalSizeString = raw.slice(0, separatorIndex)
        const totalSize = Number(totalSizeString)
        if (!Number.isInteger(totalSize) || totalSize < 0) {
          throw new RangeError(`Invalid blob web record size: ${totalSizeString}`)
        }

        const recordString = raw.slice(
          separatorIndex + 1,
          separatorIndex + 1 + Math.ceil(totalSize / 2)
        )
        const recordStream = fromCodeUnitsStream(recordString, totalSize)
        const record = await readBlobRecord(recordStream)
        const size = recordBodySize(totalSize, record.contentType)
        const { expiresAt, ...recordWithoutExpiresAt } = record
        const value = { ...recordWithoutExpiresAt, size }

        return { value, expiresAt }
      },
    })
  }

  // Methods

  /**
   * Returns metadata for `key`.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing or expired.
   */
  async head(key: string): Promise<BlobStorageMeta | undefined> {
    const record = await this._getInternal(key)
    if (record == null) return undefined

    const { stream, ...head } = record
    await stream.cancel()

    return head
  }
}
