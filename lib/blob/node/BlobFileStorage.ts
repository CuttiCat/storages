import type { FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicFileStorage, type BasicFileStorageOptions } from "#/basic/node/BasicFileStorage.ts"
import {
  readBlobRecord,
  recordBodySize,
  writeBlobRecord,
  type BlobRecord,
} from "../utils/records.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "../BlobStorage.ts"

type InputBlobFileRecord = Omit<BlobRecord, "expiresAt">

type OutputBlobFileRecord = InputBlobFileRecord & {
  size: number
}

/**
 * Options of {@link BlobFileStorage}.
 *
 * Keeps the file fields of {@link BasicFileStorageOptions} except the codecs, `rootDir`, the path
 * mappers, and `now`. `rootDir` defaults to {@link BlobFileStorage.defaultRootDir}. `keyToPath`
 * is optional here.
 */
export type BlobFileStorageOptions = Simplify<
  Omit<
    BasicFileStorageOptions<
      ReadableStream<Uint8Array>,
      InputBlobFileRecord,
      OutputBlobFileRecord,
      ReadableStream<Uint8Array>,
      BlobStorageSetOptions
    >,
    | "toInternal"
    | "fromInternal"
    | "serializeInternal"
    | "deserializeInternal"
    | "keyToPath"
    | "pathToKey"
    | "rootDir"
    | "now"
  > &
    FullyUndefinable<{
      /**
       * Directory that holds the files.
       *
       * Defaults to {@link BlobFileStorage.defaultRootDir}.
       */
      rootDir: string
      /**
       * Maps a key to a path relative to `rootDir`.
       *
       * Defaults to {@link BlobFileStorage.defaultKeyToPath}.
       */
      keyToPath: (key: string) => string
      /**
       * Maps a relative path back to a key.
       *
       * Defaults to {@link BlobFileStorage.defaultPathToKey}. Pass this with a custom `keyToPath`,
       * so `keys` yields keys that `get` accepts.
       */
      pathToKey: (relativePath: string) => string
      /**
       * Clock in milliseconds.
       *
       * Defaults to `Date.now`. Used for `createdAt`, `modifiedAt`, and expiry.
       */
      now: () => number
    }>
>

/**
 * Blob storage in files on disk.
 *
 * Each file is the byte record from `writeBlobRecord`, with no extra envelope. `set` writes that
 * record to a temporary file in the same directory and renames it into place. A failed write leaves
 * the previous file. A missing file is `undefined`. A decode error throws, and the file stays. An
 * expired entry is deleted on read. `get` returns the body stream
 * and leaves the file open until that stream is read or cancelled. `head` and `keys` close the
 * file after the header. The default directory is `.cutticat/storages/blob-file`. `clear` deletes
 * `rootDir`.
 */
export class BlobFileStorage
  extends BasicFileStorage<
    ReadableStream<Uint8Array>,
    InputBlobFileRecord,
    OutputBlobFileRecord,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions
  >
  implements BlobStorage
{
  // Static

  /**
   * Default root: `.cutticat/storages/blob-file` under the current working directory.
   *
   * @returns Directory path, read from `process.cwd` at call time.
   */
  static defaultRootDir(): string {
    return BasicFileStorage.createDefaultRootDir("blob-file")
  }

  /**
   * Maps a key to a base64url file name with a `.blob` suffix.
   *
   * The result is one file name, not a nested path. {@link defaultPathToKey} reads it back.
   *
   * @param key - Storage key.
   * @returns File name relative to `rootDir`.
   */
  static defaultKeyToPath(key: string): string {
    return BasicFileStorage.createDefaultKeyToPath(".blob")(key)
  }

  /**
   * Reads a key from a base64url file name.
   *
   * Uses the file name without its last extension. Parent directories are ignored. This is the
   * inverse of {@link defaultKeyToPath}.
   *
   * @param relativePath - Path relative to `rootDir`.
   * @returns Decoded key.
   */
  static override defaultPathToKey(relativePath: string): string {
    return BasicFileStorage.defaultPathToKey(relativePath)
  }

  // Constructor

  /**
   * @param options - Directory, path mapper, and clock. Defaults to an empty object.
   * @returns New file blob storage.
   */
  constructor({
    rootDir = BlobFileStorage.defaultRootDir(),
    keyToPath = BlobFileStorage.defaultKeyToPath,
    pathToKey = BlobFileStorage.defaultPathToKey,
    now = Date.now,
  }: Readonly<BlobFileStorageOptions> = {}) {
    super({
      rootDir,
      now,
      keyToPath,
      pathToKey,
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
      serializeInternal: entry =>
        writeBlobRecord({
          stream: entry.value.stream,
          createdAt: entry.value.createdAt,
          modifiedAt: entry.value.modifiedAt,
          contentType: entry.value.contentType,
          expiresAt: entry.expiresAt,
        }),
      deserializeInternal: async ({ stream, byteLength }) => {
        const record = await readBlobRecord(stream)
        const size = recordBodySize(byteLength, record.contentType)
        const { expiresAt, ...value } = record

        return { value: { ...value, size }, expiresAt }
      },
    })
  }

  // Methods

  /**
   * Returns metadata for `key`.
   *
   * The file is closed after the header. A missing or expired key is `undefined`.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing or expired.
   */
  async head(key: string): Promise<BlobStorageMeta | undefined> {
    const record = await this._getInternal(key)
    if (record == null) return undefined

    const { stream, ...meta } = record
    await stream.cancel()
    return meta
  }
}
