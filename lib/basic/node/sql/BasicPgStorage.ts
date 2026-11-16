import type { Pool } from "pg"
import type { DeepReadonly } from "@cutticat/types"
import type { BasicStorageSetOptions } from "#/basic/BasicStorage.ts"
import type { SqlClause } from "./utils/clause.ts"
import type { ColumnDefinitions, NoColumns, SqlFragment } from "./utils/typed.ts"
import { BasicSqlStorage, type BasicSqlStorageOptions } from "./BasicSqlStorage.ts"

/** Options of {@link BasicPgStorage}. */
export type BasicPgStorageOptions<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> = BasicSqlStorageOptions<InputType, OutputType, SetOptionsType, Columns> & {
  /** Connection pool. */
  pool: Pool
}

/**
 * Key-value rows in PostgreSQL.
 *
 * Extends {@link BasicSqlStorage}. `expires_at` is `timestamptz`. A usable TTL is PostgreSQL
 * `now()` plus that many milliseconds. Reads and the sweep compare against PostgreSQL `now()` too.
 * The pause between sweeps still uses the clock of this process.
 */
export class BasicPgStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> extends BasicSqlStorage<InputType, OutputType, SetOptionsType, Columns> {
  // Fields

  /** Connection pool. */
  protected readonly _pool: Pool

  // Constructor

  /**
   * @param options - Pool, column definitions, read and write callbacks, names, and sweep interval.
   * @returns New PostgreSQL storage.
   */
  constructor(
    options: DeepReadonly<
      BasicPgStorageOptions<InputType, OutputType, SetOptionsType, Columns>,
      Pool | SqlFragment<unknown, unknown>
    >
  ) {
    const { pool, ...rest } = options
    super(
      rest as DeepReadonly<
        BasicSqlStorageOptions<InputType, OutputType, SetOptionsType, Columns>,
        SqlFragment<unknown, unknown>
      >
    )
    this._pool = pool
  }

  // Methods

  /** @inheritdoc */
  protected override async _query<Row extends Record<string, unknown>>(
    sql: string,
    params: readonly unknown[]
  ): Promise<readonly Row[]> {
    const result = await this._pool.query<Row>(sql, [...params])
    return result.rows
  }

  /** @inheritdoc */
  protected override _placeholder(index: number): string {
    return `$${index}`
  }

  /** @inheritdoc */
  protected override _expiresAtTypeSql(): string {
    return "TIMESTAMPTZ"
  }

  /** @inheritdoc */
  protected override _nowSql(): SqlClause {
    return { sql: "now()", params: [] }
  }

  /** @inheritdoc */
  protected override _expiresAtSql(ttl: number | null, placeholder: string): SqlClause {
    const cast = `${placeholder}::double precision`
    const sql = [
      `CASE WHEN ${cast} IS NULL THEN NULL`,
      `ELSE now() + (${cast} * interval '1 millisecond') END`,
    ].join("\n")
    return { sql, params: [ttl] }
  }
}
