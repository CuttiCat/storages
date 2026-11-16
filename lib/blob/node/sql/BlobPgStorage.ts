import type { FullyUndefinable, Simplify } from "@cutticat/types"
import { type SqlFragment, sqlType } from "#/basic/node/sql/utils/typed.ts"
import { BasicPgStorage, type BasicPgStorageOptions } from "#/basic/node/sql/BasicPgStorage.ts"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "#/blob/BlobStorage.ts"
import { bytesToStream, readStreamBytes } from "#/internal/streams.ts"

const blobPgColumns: {
  body: SqlFragment<Buffer>
  content_type: SqlFragment<string | null>
  created_at: SqlFragment<Date>
  modified_at: SqlFragment<Date>
  size: SqlFragment<number>
} = {
  body: sqlType<Buffer>("BYTEA NOT NULL"),
  content_type: sqlType<string | null>("TEXT"),
  created_at: sqlType<Date>("TIMESTAMPTZ NOT NULL"),
  modified_at: sqlType<Date>("TIMESTAMPTZ NOT NULL"),
  size: sqlType<number>("INTEGER NOT NULL"),
}

/**
 * Options of {@link BlobPgStorage}.
 *
 * Keeps the PostgreSQL fields of {@link BasicPgStorageOptions} except the column definitions, the
 * read and write callbacks, and `tableName`. `tableName` defaults to
 * {@link BlobPgStorage.defaultTableName}.
 */
export type BlobPgStorageOptions = Simplify<
  Omit<
    BasicPgStorageOptions<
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
       * Defaults to {@link BlobPgStorage.defaultTableName}.
       */
      tableName: string
      /**
       * Clock in milliseconds.
       *
       * Defaults to `Date.now`. Used for `createdAt` and `modifiedAt`. Expiry uses PostgreSQL
       * `now()`.
       */
      now: () => number
    }>
>

/**
 * Blob storage in PostgreSQL.
 *
 * The body is a `bytea` column. Content type, timestamps, and size are their own columns, so
 * `head` does not read the body. The table is created on first use. An existing table is left as it
 * is. The default table name is `cutticat_storages_blob_pg`. A read skips an expired row. A missing
 * key is `undefined`. `get` returns a new stream over the body bytes `pg` already returned.
 */
export class BlobPgStorage
  extends BasicPgStorage<
    ReadableStream<Uint8Array>,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions,
    typeof blobPgColumns
  >
  implements BlobStorage
{
  // Static

  /** Default table name. */
  static readonly defaultTableName: string = BasicPgStorage.createDefaultTableName("blob_pg")

  // Constructor

  /**
   * @param options - Pool, names, sweep interval, and clock.
   * @returns New PostgreSQL blob storage.
   */
  constructor({
    pool,
    tableName = BlobPgStorage.defaultTableName,
    expiresAtIndexName,
    sweepIntervalMs,
    now = Date.now,
  }: Readonly<BlobPgStorageOptions>) {
    super({
      pool,
      tableName,
      expiresAtIndexName,
      sweepIntervalMs,
      columnDefinitions: blobPgColumns,
      write: async (stream, options) => {
        const createdAt = new Date(now())
        const body = Buffer.from(await readStreamBytes(stream))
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
      createdAt: row.created_at.getTime(),
      modifiedAt: row.modified_at.getTime(),
      ...(contentType != null && contentType.length > 0 ? { contentType } : {}),
    }
  }
}
