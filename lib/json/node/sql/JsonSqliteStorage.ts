import type { FullyUndefinable, Simplify } from "@cutticat/types"
import {
  BasicSqliteStorage,
  type BasicSqliteStorageOptions,
} from "#/basic/node/sql/BasicSqliteStorage.ts"
import { sqlType } from "#/basic/node/sql/utils/typed.ts"
import {
  JsonSchemaStorage,
  type JsonSchemaStorageOptions,
} from "#/json/neutral/JsonSchemaStorage.ts"

/**
 * Options of {@link JsonSqliteStorage}.
 *
 * Keeps the SQLite fields of {@link BasicSqliteStorageOptions} except the column definitions, the
 * read and write callbacks, and `tableName`. `tableName` defaults to
 * {@link JsonSqliteStorage.defaultTableName}. Schema fields come from
 * {@link JsonSchemaStorageOptions}, except `storage`.
 */
export type JsonSqliteStorageOptions<ValueType = unknown> = Simplify<
  Omit<BasicSqliteStorageOptions<ValueType>, "columnDefinitions" | "read" | "write" | "tableName"> &
    FullyUndefinable<{
      /**
       * Table name. Quoted as an identifier.
       *
       * Defaults to {@link JsonSqliteStorage.defaultTableName}.
       */
      tableName: string
    }> &
    Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * JSON text rows in SQLite.
 *
 * The table is created on first use. Columns are `key` (text primary key), `value` (text), and
 * `expires_at` (integer milliseconds). An existing table is left as it is. The default table name
 * is {@link JsonSqliteStorage.defaultTableName}. A usable TTL is
 * {@link BasicSqliteStorageOptions.now} plus that many milliseconds. A read skips a row after that.
 * The pause between deletes belongs to this object. Its first call deletes expired rows. Later
 * calls wait `sweepIntervalMs`. The default is one hour. A value that is not JSON throws, and the
 * row stays. A value that fails `schema` throws, and the row stays.
 */
export class JsonSqliteStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Static

  /** Default table name. */
  static readonly defaultTableName: string =
    BasicSqliteStorage.createDefaultTableName("json_sqlite")

  // Constructor

  /**
   * @param options - Database, names, sweep interval, clock, and optional schema.
   * @returns New JSON SQLite storage.
   */
  constructor({
    database,
    tableName = JsonSqliteStorage.defaultTableName,
    expiresAtIndexName,
    sweepIntervalMs,
    now,
    ...schemaOptions
  }: Readonly<JsonSqliteStorageOptions<ValueType>>) {
    super({
      storage: new BasicSqliteStorage({
        database,
        tableName,
        expiresAtIndexName,
        sweepIntervalMs,
        now,
        columnDefinitions: {
          value: sqlType<string>("TEXT NOT NULL"),
        },
        write: value => ({ value: JSON.stringify(value) }),
        read: async select => {
          const row = await select(["value"])
          if (row == null) return undefined
          return JSON.parse(row.value) as ValueType
        },
      }),
      ...schemaOptions,
    })
  }
}
