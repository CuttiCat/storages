import type { FullyUndefinable } from "@cutticat/types"
import type { BasicStorage, BasicStorageSetOptions } from "#/basic/BasicStorage.ts"

/**
 * Options of {@link BlobStorage.set}.
 *
 * Same fields as {@link BasicStorageSetOptions}, plus an optional media type.
 */
export type BlobStorageSetOptions = BasicStorageSetOptions &
  FullyUndefinable<{
    /**
     * Media type of the stored bytes.
     *
     * Omit it to store the bytes without a media type.
     */
    contentType: string
  }>

/**
 * Metadata returned by {@link BlobStorage.head}.
 *
 * `size` is always set. The other fields are set when the backend recorded them.
 */
export type BlobStorageMeta = {
  /** Byte length of the stored value. */
  size: number
} & FullyUndefinable<{
  /** Media type recorded with the bytes. */
  contentType: string
  /** Milliseconds of the `set` that stored this value. */
  modifiedAt: number
  /** Milliseconds of the `set` that stored this value. A later `set` replaces it. */
  createdAt: number
}>

/**
 * Blob key-value storage.
 *
 * `set` stores a `ReadableStream` of bytes. `get`, `values`, and `entries` return a
 * `ReadableStream` of those bytes. `head` reads metadata without opening the body. A missing `ttl`
 * and `Infinity` keep the value.
 */
export type BlobStorage<
  MetaType extends BlobStorageMeta = BlobStorageMeta,
  SetOptionsType extends BlobStorageSetOptions = BlobStorageSetOptions,
> = BasicStorage<ReadableStream<Uint8Array>, ReadableStream<Uint8Array>, SetOptionsType> & {
  /**
   * Returns metadata for `key` without opening the body.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing.
   */
  head(key: string): Promise<MetaType | undefined>
}
