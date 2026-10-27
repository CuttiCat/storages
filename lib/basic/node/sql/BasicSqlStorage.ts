import type { DeepReadonly, FullyUndefinable, MaybePromise } from "@cutticat/types"
import { entriesFromKeys, valuesFromKeys } from "@/basic/utils/iteration.js"
import { isUsableTtl } from "@/basic/utils/ttl.js"
import type { BasicStorage, BasicStorageSetOptions } from "@/basic/BasicStorage.js"
import type { SqlClause } from "./utils/clause.js"
import type {
  ColumnBinds,
  ColumnDefinitions,
  ColumnResults,
  NoColumns,
  SqlFragment,
} from "./utils/typed.js"

/** Options of {@link BasicSqlStorage}. */
export type BasicSqlStorageOptions<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> = {
  /** Reads one value. */
  read: BasicSqlStorageRead<OutputType, NoInfer<Columns>>
  /** Builds column values for one insert. */
  write: BasicSqlStorageWrite<InputType, SetOptionsType, NoInfer<Columns>>
  /** Table name. Quoted as an identifier. */
  tableName: string
} & FullyUndefinable<{
  /**
   * Columns inserted between `key` and `expires_at`.
   *
   * Each key is a column name. The class quotes it. `sql` is the type clause, without the name and
   * without a trailing comma. An empty clause throws. `select` and `write` use these keys. Defaults
   * to no extra columns. An existing table is not changed.
   */
  columnDefinitions: Columns
  /**
   * Name of the index on `expires_at`. Quoted as an identifier.
   *
   * Defaults to `<tableName>_expires_at`.
   */
  expiresAtIndexName: string
  /**
   * Pause between deletes of expired rows, in milliseconds.
   *
   * The pause belongs to this object. Defaults to {@link BasicSqlStorage.defaultSweepIntervalMs}.
   * The first call of an instance still deletes. Later calls of that instance wait.
   */
  sweepIntervalMs: number
}>

/**
 * Reads one value.
 *
 * Ask `select` for the columns. The key is already bound. A missing or expired key is `undefined`.
 *
 * @param select - Reads columns for the key passed to `get`.
 * @returns Value, `undefined` when there is no live row, or a promise of either.
 */
export type BasicSqlStorageRead<
  OutputType = unknown,
  Columns extends ColumnDefinitions = NoColumns,
> = (select: BasicSqlStorageSelect<Columns>) => MaybePromise<OutputType | undefined>

/**
 * Reads columns for the key passed to `get`.
 *
 * Names come from `columnDefinitions` and are quoted. A row past `expires_at` is skipped. A
 * missing or expired key is `undefined`.
 *
 * @param columns - Column names to return.
 * @returns The row, or `undefined` when there is no live row.
 */
export type BasicSqlStorageSelect<Columns extends ColumnDefinitions = NoColumns> = <
  Name extends keyof Columns & string,
>(
  columns: readonly Name[]
) => Promise<ColumnResults<Columns, Name> | undefined>

/**
 * Builds column values for one insert.
 *
 * Returns one value for every key of `columnDefinitions`. The class quotes each key and binds the
 * value. It sets `expires_at` from the TTL. Leave `key` and `expires_at` out of the result.
 *
 * @param value - Value passed to `set`.
 * @param options - Settings passed to `set`. `undefined` when that argument is omitted.
 * @returns Column values, or a promise of them.
 */
export type BasicSqlStorageWrite<
  InputType = unknown,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> = (
  value: InputType,
  options: DeepReadonly<SetOptionsType> | undefined
) => MaybePromise<ColumnBinds<Columns>>

/**
 * Key-value rows in a SQL database.
 *
 * The table is created on first use. The class always adds `key` (text primary key) and
 * `expires_at`. `columnDefinitions` names the columns between them. Each value is a type clause
 * from `sqlType`. An existing table is left as it is. A different shape needs a new table name.
 * `read` and `write` may return a promise. `read` receives `select` for the key of this `get` and
 * asks it for columns. `write` returns one bind value per column. The class inserts `key` and sets
 * `expires_at` from a usable TTL, or `NULL` when the row is kept. `options` is `undefined` when
 * `set` omits that argument. Reads and `keys` skip a row past `expires_at`. A missing key is
 * `undefined`. A decode error throws, and the row stays. Deletes of expired rows are paced per
 * instance. The first call of an instance deletes them. Later calls of that same instance wait
 * until {@link BasicSqlStorageOptions.sweepIntervalMs} has passed. Reads skip those rows before
 * that. A dialect supplies placeholders, the `expires_at` type, the clock expression, and the
 * expression stored in `expires_at`.
 */
export abstract class BasicSqlStorage<
  InputType = unknown,
  OutputType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
  Columns extends ColumnDefinitions = NoColumns,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Static

  /**
   * Builds a table name.
   *
   * The name is `cutticat_storages_<name>`.
   *
   * @param name - Suffix after `cutticat_storages_`.
   * @returns Table name.
   */
  static createDefaultTableName(name: string): string {
    return `cutticat_storages_${name}`
  }

  /** Default pause between deletes of expired rows, in milliseconds. */
  static readonly defaultSweepIntervalMs: number = 60 * 60 * 1000

  // Fields

  // - Protected

  /** Quoted table name. */
  protected readonly _tableName: string

  /** Reads one value. */
  protected readonly _read: BasicSqlStorageRead<OutputType, Columns>

  /** Builds column values for one insert. */
  protected readonly _write: BasicSqlStorageWrite<InputType, SetOptionsType, Columns>

  /** Quoted column name and type clause, for each column between `key` and `expires_at`. */
  protected readonly _columnDefinitions: readonly string[]

  /** Quoted name of the index on `expires_at`. */
  protected readonly _expiresAtIndex: string

  /** Pause between deletes of expired rows, in milliseconds. */
  protected readonly _sweepIntervalMs: number

  // - Private

  private _initialized = false
  private _lastSweepAt = 0

  // Constructor

  /**
   * @param options - Column definitions, read and write callbacks, names, and sweep interval.
   * @returns New SQL storage.
   */
  constructor({
    read,
    write,
    columnDefinitions = {},
    tableName,
    expiresAtIndexName = `${tableName}_expires_at`,
    sweepIntervalMs = BasicSqlStorage.defaultSweepIntervalMs,
  }: DeepReadonly<
    BasicSqlStorageOptions<InputType, OutputType, SetOptionsType, Columns>,
    SqlFragment<unknown, unknown>
  >) {
    this._tableName = this._quoteIdentifier(tableName)
    this._expiresAtIndex = this._quoteIdentifier(expiresAtIndexName)
    this._sweepIntervalMs = sweepIntervalMs
    this._read = read
    this._write = write
    this._columnDefinitions = Object.entries(columnDefinitions).map(([name, { sql }]) => {
      sql = sql.trim()
      if (sql.length === 0) throw new Error(`Column "${name}" has an empty type clause`)
      return `${this._quoteIdentifier(name)} ${sql}`
    })
  }

  // Methods

  // - Public

  /** @inheritdoc */
  async get(key: string): Promise<OutputType | undefined> {
    await this._prepare()
    return this._read(columns => this._select(key, columns))
  }

  /** @inheritdoc */
  async set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void> {
    await this._prepare()

    const ttl = options?.ttl
    const columns = await this._write(value, options)

    await this._insert(key, columns, isUsableTtl(ttl) ? ttl : null)
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await this._prepare()
    await this._query(`DELETE FROM ${this._tableName} WHERE key = ${this._placeholder(1)}`, [key])
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    await this._prepare()
    await this._query(`DELETE FROM ${this._tableName}`, [])
  }

  /** @inheritdoc */
  async *keys(): AsyncIterableIterator<string> {
    await this._prepare()

    const live = this._liveRows()
    const rows = await this._query<{ key: string }>(
      `SELECT key FROM ${this._tableName} WHERE ${live.sql}`,
      live.params
    )

    for (const row of rows) yield row.key
  }

  /** @inheritdoc */
  values(): AsyncIterableIterator<OutputType> {
    return valuesFromKeys(this)
  }

  /** @inheritdoc */
  entries(): AsyncIterableIterator<[string, OutputType]> {
    return entriesFromKeys(this)
  }

  // - Protected

  /**
   * Runs one statement.
   *
   * @param sql - Statement text.
   * @param params - Bound values, in placeholder order.
   * @returns Rows the statement returned. Empty when the statement writes.
   */
  protected abstract _query<Row extends Record<string, unknown>>(
    sql: string,
    params: readonly unknown[]
  ): Promise<readonly Row[]>

  /**
   * Builds the placeholder for one bound value.
   *
   * `index` starts at 1.
   *
   * @param index - Position in the parameter list.
   * @returns Placeholder text.
   */
  protected abstract _placeholder(index: number): string

  /**
   * Type clause of the `expires_at` column.
   *
   * The class writes it after the name. No trailing comma.
   *
   * @returns Type clause, such as `TIMESTAMPTZ`.
   */
  protected abstract _expiresAtTypeSql(): string

  /**
   * SQL for the current time, and the values bound into it.
   *
   * Live rows and the sweep compare `expires_at` with this expression.
   *
   * @returns Clock expression and its bound values.
   */
  protected abstract _nowSql(): SqlClause

  /**
   * Expression stored in `expires_at`, and the values bound into it.
   *
   * `placeholder` is the parameter reserved for this expression. `ttl` is the TTL in milliseconds,
   * or `null` when the row is kept. The returned values are bound after the column values.
   *
   * @param ttl - TTL in milliseconds, or `null` when the row is kept.
   * @param placeholder - Placeholder reserved for this expression.
   * @returns Expression and its bound values.
   */
  protected abstract _expiresAtSql(ttl: number | null, placeholder: string): SqlClause

  /**
   * Quotes an identifier.
   *
   * The constructor calls this before the subclass assigns its fields.
   *
   * @param name - Identifier.
   * @returns Quoted identifier.
   */
  protected _quoteIdentifier(name: string): string {
    return `"${name.replaceAll('"', '""')}"`
  }

  /**
   * Names the proposed row in an update assignment.
   *
   * @param quotedName - Quoted column name.
   * @returns SQL for the inserted value of that column.
   */
  protected _excluded(quotedName: string): string {
    return `EXCLUDED.${quotedName}`
  }

  /**
   * Update clause for a row that already has this key.
   *
   * @param assignments - Column assignments, separated by commas.
   * @returns SQL appended after the `INSERT`.
   */
  protected _conflictUpdateSql(assignments: string): string {
    return `ON CONFLICT (key) DO UPDATE SET ${assignments}`
  }

  /**
   * Statement that indexes `expires_at`.
   *
   * The default is a partial index of rows that expire. A dialect without partial indexes
   * replaces the statement.
   *
   * @returns Index statement.
   */
  protected _expiresAtIndexSql(): string {
    return [
      `CREATE INDEX IF NOT EXISTS ${this._expiresAtIndex}`,
      `ON ${this._tableName} (expires_at)`,
      "WHERE expires_at IS NOT NULL",
    ].join("\n")
  }

  /**
   * Creates the table and index on first use.
   *
   * An existing table is left as it is. Later calls do nothing. A subclass query that does not go
   * through `get` calls this first.
   *
   * @returns Promise that resolves when the table and index exist.
   */
  protected async _ensureInitialized(): Promise<void> {
    if (this._initialized) return

    const columns = [
      "key TEXT PRIMARY KEY",
      ...this._columnDefinitions,
      `expires_at ${this._expiresAtTypeSql()}`,
    ]

    const sql = [
      `CREATE TABLE IF NOT EXISTS ${this._tableName} (`,
      columns.join(",\n  "),
      ")",
    ].join("\n")

    await this._query(sql, [])
    await this._query(this._expiresAtIndexSql(), [])

    this._initialized = true
  }

  /**
   * Reads columns for one key.
   *
   * Names come from `columnDefinitions` and are quoted. A row past `expires_at` is skipped. A
   * missing or expired key is `undefined`. Initializes storage when needed.
   *
   * @param key - Storage key.
   * @param columns - Column names to return.
   * @returns The row, or `undefined` when there is no live row.
   */
  protected async _select<Name extends keyof Columns & string>(
    key: string,
    columns: readonly Name[]
  ): Promise<ColumnResults<Columns, Name> | undefined> {
    await this._prepare()

    const live = this._liveRows()
    const list = columns.map(name => this._quoteIdentifier(name)).join(", ")
    const sql = [
      `SELECT ${list} FROM ${this._tableName}`,
      `WHERE key = ${this._placeholder(1)} AND (${live.sql})`,
    ].join("\n")
    const rows = await this._query<ColumnResults<Columns, Name>>(sql, [key, ...live.params])

    return rows[0]
  }

  /**
   * Initializes storage when needed, then deletes expired rows when the sweep interval has passed.
   *
   * The first call of an instance sweeps. Later calls of that instance skip the delete until
   * `sweepIntervalMs` has passed.
   *
   * @returns Promise that resolves when initialization and any sweep have finished.
   */
  protected async _prepare(): Promise<void> {
    await this._ensureInitialized()

    const now = Date.now()
    if (now - this._lastSweepAt < this._sweepIntervalMs) return

    const expired = this._expiredRows()
    await this._query(`DELETE FROM ${this._tableName} WHERE ${expired.sql}`, expired.params)
    this._lastSweepAt = Date.now()
  }

  // - Private

  /**
   * Rows that are still readable.
   *
   * The clause is used in `WHERE` after the key test, and alone when listing keys. It compares
   * `expires_at` with {@link _nowSql}.
   *
   * @returns Predicate and its bound values.
   */
  private _liveRows(): SqlClause {
    const now = this._nowSql()
    return { sql: `expires_at IS NULL OR expires_at > ${now.sql}`, params: now.params }
  }

  /**
   * Rows a sweep deletes.
   *
   * Compares `expires_at` with {@link _nowSql}.
   *
   * @returns Predicate and its bound values.
   */
  private _expiredRows(): SqlClause {
    const now = this._nowSql()
    return { sql: `expires_at IS NOT NULL AND expires_at <= ${now.sql}`, params: now.params }
  }

  /**
   * Inserts or replaces one row.
   *
   * Column names come from `columns` and are quoted. `expires_at` comes from {@link _expiresAtSql}.
   *
   * @param key - Storage key.
   * @param columns - Values for the columns between `key` and `expires_at`.
   * @param ttl - TTL in milliseconds, or `null` when the row is kept.
   * @returns Promise that resolves when the row is stored.
   */
  private async _insert(
    key: string,
    columns: ColumnBinds<Columns>,
    ttl: number | null
  ): Promise<void> {
    const names = Object.keys(columns) as (keyof Columns & string)[]
    const quotedNames = names.map(name => this._quoteIdentifier(name))
    const placeholders = names.map((_, index) => this._placeholder(index + 2))
    const expiresAt = this._expiresAtSql(ttl, this._placeholder(names.length + 2))
    const columnSql = ["key", ...quotedNames, "expires_at"].join(", ")
    const valuesSql = [this._placeholder(1), ...placeholders, expiresAt.sql].join(", ")
    const assignments = [
      ...quotedNames.map(name => `${name} = ${this._excluded(name)}`),
      `expires_at = ${this._excluded("expires_at")}`,
    ].join(", ")
    const sql = [
      `INSERT INTO ${this._tableName} (${columnSql})`,
      `VALUES (${valuesSql})`,
      this._conflictUpdateSql(assignments),
    ].join("\n")

    await this._query(sql, [key, ...names.map(name => columns[name]), ...expiresAt.params])
  }
}
