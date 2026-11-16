import type { FullyUndefinable, Simplify } from "@cutticat/types"
import { sqlType } from "#/basic/node/sql/utils/typed.ts"
import { BasicPgStorage, type BasicPgStorageOptions } from "#/basic/node/sql/BasicPgStorage.ts"
import {
  JsonSchemaStorage,
  type JsonSchemaStorageOptions,
} from "#/json/neutral/JsonSchemaStorage.ts"

/**
 * Options of {@link JsonPgStorage}.
 *
 * Keeps the PostgreSQL fields of {@link BasicPgStorageOptions} except the column definitions, the
 * read and write callbacks, and `tableName`. `tableName` defaults to
 * {@link JsonPgStorage.defaultTableName}. Schema fields come from {@link JsonSchemaStorageOptions},
 * except `storage`.
 */
export type JsonPgStorageOptions<ValueType = unknown> = Simplify<
  Omit<BasicPgStorageOptions<ValueType>, "columnDefinitions" | "read" | "write" | "tableName"> &
    FullyUndefinable<{
      /**
       * Table name. Quoted as an identifier.
       *
       * Defaults to {@link JsonPgStorage.defaultTableName}.
       */
      tableName: string
    }> &
    Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * JSONB rows in PostgreSQL.
 *
 * The table is created on first use. Columns are `key` (text primary key), `value` (jsonb), and
 * `expires_at` (timestamptz). An existing table is left as it is. The default table name is
 * {@link JsonPgStorage.defaultTableName}. `pg` parses `jsonb` on read. A usable TTL is PostgreSQL
 * `now()` plus that many milliseconds. A read skips a row after that. The pause between deletes
 * belongs to this object. Its first call deletes expired rows. Later calls wait `sweepIntervalMs`.
 * The default is one hour. A value that fails `schema` throws, and the row stays.
 */
export class JsonPgStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Static

  /** Default table name. */
  static readonly defaultTableName: string = BasicPgStorage.createDefaultTableName("json_pg")

  // Constructor

  /**
   * @param options - Pool, names, sweep interval, and optional schema.
   * @returns New JSON PostgreSQL storage.
   */
  constructor({
    pool,
    tableName = JsonPgStorage.defaultTableName,
    expiresAtIndexName,
    sweepIntervalMs,
    ...schemaOptions
  }: Readonly<JsonPgStorageOptions<ValueType>>) {
    super({
      storage: new BasicPgStorage({
        pool,
        tableName,
        expiresAtIndexName,
        sweepIntervalMs,
        columnDefinitions: {
          value: sqlType<ValueType, string>("JSONB NOT NULL"),
        },
        write: value => ({ value: JSON.stringify(value) }),
        read: async select => (await select(["value"]))?.value,
      }),
      ...schemaOptions,
    })
  }
}
