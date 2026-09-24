import type { Pool } from "pg"
import type { FullyUndefinable } from "@cutticat/types"
import { isUsableTtl } from "./utils/ttl.js"
import { SchemaJsonStorage, type SchemaJsonStorageOptions } from "./SchemaJsonStorage.js"

/** Options for creating PgJsonStorage. */
export type PgJsonStorageOptions<T = unknown> = {
  /** PostgreSQL connection pool (from the `pg` package). */
  pool: Pool
} & FullyUndefinable<{
  /** Table name. */
  tableName: string
  /** Clock used for expiry. Defaults to `Date.now`. */
  now: () => number
}> &
  Omit<SchemaJsonStorageOptions<T>, "prepareRaw">

/**
 * PostgreSQL-based storage.
 * Uses a table with key, value (jsonb), and expires_at columns.
 * Writes JSON and reads the value node-pg already decoded from jsonb.
 * Expiry accepts a `Date`, a finite timestamp in milliseconds, or a date string.
 * Optionally validates via a Zod schema.
 * Requires the `pg` peer dependency.
 *
 * @template T - Type of stored values (default `unknown`).
 *
 * @example
 * ```typescript
 * import { Pool } from "pg"
 * import { PgJsonStorage } from "@cutticat/storages/node"
 *
 * const pool = new Pool({ connectionString: process.env.DATABASE_URL })
 * const storage = new PgJsonStorage({ pool, tableName: "app_cache" })
 * await storage.set("key", { id: 1 }, 60000)
 * ```
 */
export class PgJsonStorage<T = unknown> extends SchemaJsonStorage<T> {
  // Fields

  /** Connection pool used for queries. */
  private readonly _pool: Pool
  /** Quoted table name. */
  private readonly _tableName: string
  /** Clock used for expiry checks. */
  private readonly _now: () => number

  /** Whether this instance has created the table. */
  private _initialized = false

  // Constructor

  /**
   * Creates a PgJsonStorage instance.
   *
   * @param options - Connection pool, table name, clock, and optional schema checked on read.
   */
  constructor({
    pool,
    tableName = "cutticat_pg_storage",
    now = Date.now,
    ...schemaOptions
  }: Readonly<PgJsonStorageOptions<T>>) {
    super({ ...schemaOptions, prepareRaw: raw => raw })

    this._pool = pool
    this._tableName = `"${tableName.replace(/"/g, '""')}"`
    this._now = now
  }

  // Methods

  // - Public

  /** @inheritdoc */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    await this._ensureTable()

    const expiresAt = isUsableTtl(ttl) ? new Date(this._now() + ttl) : null

    await this._pool.query(
      `
      INSERT INTO ${this._tableName} (key, value, expires_at)
      VALUES ($1, $2::jsonb, $3)
      ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, expires_at = $3
    `,
      [key, JSON.stringify(value), expiresAt]
    )
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName} WHERE key = $1`, [key])
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName}`)
  }

  // - Protected

  /** @inheritdoc */
  protected async _getRaw(key: string): Promise<unknown> {
    await this._ensureTable()

    const result = await this._pool.query(
      `SELECT value, expires_at FROM ${this._tableName} WHERE key = $1`,
      [key]
    )

    const row = result.rows[0]
    if (row == null) return undefined

    const expiresAt = expiryMs(row.expires_at)
    if (expiresAt != null && this._now() >= expiresAt) {
      await this.delete(key)
      return undefined
    }

    return row.value
  }

  // - Private

  /** Creates the table on the first query. A failed create can be retried. */
  private async _ensureTable(): Promise<void> {
    if (this._initialized) return

    await this._pool.query(`
      CREATE TABLE IF NOT EXISTS ${this._tableName} (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        expires_at TIMESTAMPTZ
      )
    `)

    this._initialized = true
  }
}

/**
 * Reads an expiry timestamp from a pg cell.
 *
 * @param value - `Date`, epoch milliseconds, or a date string.
 * @returns Epoch milliseconds, or `undefined` when the cell has no expiry.
 */
function expiryMs(value: unknown): number | undefined {
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }

  return undefined
}
