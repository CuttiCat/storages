import type { DatabaseSync, SQLInputValue } from "node:sqlite"
import type { DeepReadonly, FullyUndefinable } from "@cutticat/types"
import type { BasicStorageSetOptions } from "#/basic/BasicStorage.ts"
import type { SqlClause } from "./utils/clause.ts"
import type { ColumnDefinitions, NoColumns, SqlFragment } from "./utils/typed.ts"
import { BasicSqlStorage, type BasicSqlStorageOptions } from "./BasicSqlStorage.ts"

/** Options of {@link BasicSqliteStorage}. */
export type BasicSqliteStorageOptions<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> = BasicSqlStorageOptions<InputType, OutputType, SetOptionsType, Columns> & {
  /** Open database. The caller closes it. */
  database: DatabaseSync
} & FullyUndefinable<{
    /**
     * Clock in milliseconds.
     *
     * A usable TTL is this clock plus that many milliseconds. Reads and the sweep compare against
     * it. Defaults to `Date.now`. The pause between sweeps still uses the clock of this process.
     */
    now: () => number
  }>

/**
 * Key-value rows in SQLite.
 *
 * Extends {@link BasicSqlStorage}. `expires_at` is an integer number of milliseconds. A usable TTL
 * is {@link BasicSqliteStorageOptions.now} plus that many milliseconds. Reads and the sweep
 * compare against that clock. The pause between sweeps still uses the clock of this process. The
 * caller opens the database and closes it.
 */
export class BasicSqliteStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> extends BasicSqlStorage<InputType, OutputType, SetOptionsType, Columns> {
  // Fields

  /** Open database. The caller closes it. */
  protected readonly _database: DatabaseSync

  /** Clock in milliseconds. */
  protected readonly _now: () => number

  // Constructor

  /**
   * @param options - Database, column definitions, read and write callbacks, names, sweep
   * interval, and clock.
   * @returns New SQLite storage.
   */
  constructor(
    options: DeepReadonly<
      BasicSqliteStorageOptions<InputType, OutputType, SetOptionsType, Columns>,
      DatabaseSync | SqlFragment<unknown, unknown>
    >
  ) {
    const { database, now = Date.now, ...rest } = options
    super(
      rest as DeepReadonly<
        BasicSqlStorageOptions<InputType, OutputType, SetOptionsType, Columns>,
        SqlFragment<unknown, unknown>
      >
    )
    this._database = database
    this._now = now
  }

  // Methods

  /** @inheritdoc */
  protected override async _query<Row extends Record<string, unknown>>(
    sql: string,
    params: readonly unknown[]
  ): Promise<readonly Row[]> {
    const rows = this._database.prepare(sql).all(...(params as SQLInputValue[]))
    return rows as unknown as readonly Row[]
  }

  /** @inheritdoc */
  protected override _placeholder(_index: number): string {
    return "?"
  }

  /** @inheritdoc */
  protected override _expiresAtTypeSql(): string {
    return "INTEGER"
  }

  /** @inheritdoc */
  protected override _nowSql(): SqlClause {
    return { sql: "?", params: [this._now()] }
  }

  /** @inheritdoc */
  protected override _expiresAtSql(ttl: number | null, placeholder: string): SqlClause {
    return { sql: placeholder, params: [ttl == null ? null : this._now() + ttl] }
  }
}
