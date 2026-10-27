import type { FullyUndefinable } from "@cutticat/types"

/**
 * Phantom key for the type a read returns.
 *
 * Present only on the type. {@link sqlType} does not set it.
 */
declare const sqlResult: unique symbol

/**
 * Phantom key for the type `write` binds.
 *
 * Present only on the type. {@link sqlType} does not set it.
 */
declare const sqlBind: unique symbol

/**
 * SQL type clause plus the TypeScript types of that cell.
 *
 * `Result` is what a read returns. `Bind` is what `write` passes to the driver.
 */
export type SqlFragment<Result = unknown, Bind = Result> = {
  /** Type clause, without the column name. */
  sql: string
} & FullyUndefinable<{
  /** Type a read returns. Present only on the type. */
  [sqlResult]: Result
  /** Type `write` binds. Present only on the type. */
  [sqlBind]: Bind
}>

/**
 * Column name to {@link SqlFragment}.
 *
 * An empty map means the table has only `key` and `expires_at`.
 */
export type ColumnDefinitions = Record<string, SqlFragment>

/**
 * Column map with no columns.
 *
 * `select` accepts no names. `write` returns an empty object. The cell type is `never`, so a
 * missing column is not `unknown`.
 */
export type NoColumns = Record<never, SqlFragment<never>>

/**
 * Type a read returns for one fragment.
 *
 * @param Fragment - Column fragment.
 * @returns Read type.
 */
export type ColumnResult<Fragment> =
  Fragment extends SqlFragment<infer Result, unknown> ? Result : never

/**
 * Cells returned for the requested column names.
 *
 * @param Columns - Column map.
 * @param Name - Names passed to `select`.
 * @returns One field per requested name.
 */
export type ColumnResults<Columns extends ColumnDefinitions, Name extends keyof Columns> = {
  [Key in Name]: ColumnResult<Columns[Key]>
}

/**
 * Type `write` binds for one fragment.
 *
 * @param Fragment - Column fragment.
 * @returns Bind type.
 */
export type ColumnBind<Fragment> = Fragment extends SqlFragment<unknown, infer Bind> ? Bind : never

/**
 * Bind values for every column.
 *
 * @param Columns - Column map.
 * @returns Object `write` returns.
 */
export type ColumnBinds<Columns extends ColumnDefinitions> = {
  [Name in keyof Columns]: ColumnBind<Columns[Name]>
}

/**
 * Declares a column type clause and the TypeScript types of its cell.
 *
 * `Result` is what a read returns. `Bind` defaults to `Result`. Pass a second type argument when
 * the driver binds one type and returns another, as with `jsonb`. The string is the SQL type
 * clause, without the column name. It does not check `Result` or `Bind`.
 *
 * @param sql - Type clause, such as `BYTEA NOT NULL`.
 * @returns Fragment stored in `columnDefinitions`.
 */
export function sqlType<Result, Bind = Result>(sql: string): SqlFragment<Result, Bind> {
  return { sql }
}
