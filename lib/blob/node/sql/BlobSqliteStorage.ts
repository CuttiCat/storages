import type { FullyUndefinable, Simplify } from "@cutticat/types"
import {
  BasicSqliteStorage,
  type BasicSqliteStorageOptions,
} from "#/basic/node/sql/BasicSqliteStorage.ts"
import { type SqlFragment, sqlType } from "#/basic/node/sql/utils/typed.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "#/blob/BlobStorage.ts"
import { bytesToStream, readStreamBytes } from "#/internal/streams.ts"

const blobSqliteColumns: {
  body: SqlFragment<Uint8Array>
  content_type: SqlFragment<string | null>
  created_at: SqlFragment<number>
  modified_at: SqlFragment<number>
  size: SqlFragment<number>
} = {
  body: sqlType<Uint8Array>("BLOB NOT NULL"),
  content_type: sqlType<string | null>("TEXT"),
  created_at: sqlType<number>("INTEGER NOT NULL"),
  modified_at: sqlType<number>("INTEGER NOT NULL"),
  size: sqlType<number>("INTEGER NOT NULL"),
}

/**
 * Options of {@link BlobSqliteStorage}.
 *
 * Keeps the SQLite fields of {@link BasicSqliteStorageOptions} except the column definitions, the
 * read and write callbacks, and `tableName`. `tableName` defaults to
 * {@link BlobSqliteStorage.defaultTableName}.
 */
export type BlobSqliteStorageOptions = Simplify<
  Omit<
    BasicSqliteStorageOptions<
      ReadableStream<Uint8Array>,
      ReadableStream<Uint8Array>,
      BlobStorageSetOptions
    >,
    "columnDefinitions" | "read" | "write" | "tableName"
  > &
    FullyUndefinable<{
      /**
       * Table name. Quoted as an identifier.
       *
       * Defaults to {@link BlobSqliteStorage.defaultTableName}.
       */
      tableName: string
    }>
>

/**
 * Blob storage in SQLite.
 *
 * The body is a `BLOB` column. Content type, timestamps, and size are their own columns, so `head`
 * does not read the body. The table is created on first use. An existing table is left as it is.
 * The default table name is `cutticat_storages_blob_sqlite`. Timestamps and `expires_at` are
 * integer milliseconds from {@link BasicSqliteStorageOptions.now}. A read skips an expired row. A
 * missing key is `undefined`. `get` returns a new stream over the stored bytes. The caller opens
 * the database and closes it.
 */
export class BlobSqliteStorage
  extends BasicSqliteStorage<
    ReadableStream<Uint8Array>,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions,
    typeof blobSqliteColumns
  >
  implements BlobStorage
{
  // Static

  /** Default table name. */
  static readonly defaultTableName: string =
    BasicSqliteStorage.createDefaultTableName("blob_sqlite")

  // Constructor

  /**
   * @param options - Database, names, sweep interval, and clock.
   * @returns New SQLite blob storage.
   */
  constructor({
    database,
    tableName = BlobSqliteStorage.defaultTableName,
    expiresAtIndexName,
    sweepIntervalMs,
    now = Date.now,
  }: Readonly<BlobSqliteStorageOptions>) {
    super({
      database,
      tableName,
      expiresAtIndexName,
      sweepIntervalMs,
      now,
      columnDefinitions: blobSqliteColumns,
      write: async (stream, options) => {
        const createdAt = now()
        const body = await readStreamBytes(stream)
        const contentType = options?.contentType

        return {
          body,
          content_type: contentType != null && contentType.length > 0 ? contentType : null,
          created_at: createdAt,
          modified_at: createdAt,
          size: body.byteLength,
        }
      },
      read: async select => {
        const row = await select(["body"])
        return row != null ? bytesToStream(row.body) : undefined
      },
    })
  }

  // Methods

  /**
   * Returns metadata for `key` without reading the body.
   *
   * An expired or missing key is `undefined`.
   *
   * @param key - Storage key.
   * @returns Metadata, or `undefined` when the key is missing or expired.
   */
  async head(key: string): Promise<BlobStorageMeta | undefined> {
    const row = await this._select(key, ["content_type", "created_at", "modified_at", "size"])
    if (row == null) return undefined

    const contentType = row.content_type

    return {
      size: row.size,
      createdAt: row.created_at,
      modifiedAt: row.modified_at,
      ...(contentType != null && contentType.length > 0 ? { contentType } : {}),
    }
  }
}
