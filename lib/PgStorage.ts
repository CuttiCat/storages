import type { z } from "zod"
import type { Pool } from "pg"
import type { FullyUndefinable } from "@cutticat/types"
import type { Storage } from "./Storage.js"

/** Options for creating PgStorage. */
export type PgStorageOptions<T = unknown> = {
  /** PostgreSQL connection pool (from the pg package) */
  pool: Pool
} & FullyUndefinable<{
  /** Table name */
  tableName: string
  /** Optional Zod schema for validation on read */
  schema: z.ZodSchema<T>
  /** When true, throw on parse/validation errors instead of returning undefined */
  throwOnParseError: boolean
  /** Function to get the current time (default Date.now, useful for tests) */
  now: () => number
}>

/**
 * PostgreSQL-based storage.
 * Uses a table with key, value (jsonb), and expires_at columns.
 * Serializes values to JSON on write and deserializes on read.
 * Optionally validates via a Zod schema.
 * Requires the `pg` peer dependency.
 *
 * @template T - Type of stored values (default unknown)
 *
 * @example
 * ```typescript
 * import { Pool } from "pg"
 * import { PgStorage } from "@cutticat/storages/node"
 *
 * const pool = new Pool({ connectionString: process.env.DATABASE_URL })
 * const storage = new PgStorage({ pool, tableName: "app_cache" })
 * await storage.set("key", { id: 1 }, 60000)
 * ```
 */
export class PgStorage<T = unknown> implements Storage<T> {
  // Fields

  private readonly _pool: Pool
  private readonly _tableName: string
  private readonly _schema: z.ZodSchema<T> | undefined
  private readonly _throwOnParseError: boolean
  private readonly _now: () => number

  private _initialized = false

  // Constructor

  /**
   * Creates a PgStorage instance.
   *
   * @param options - Options with pool, table name, and optional Zod schema
   */
  constructor({
    pool,
    tableName = "cutticat_pg_storage",
    schema,
    throwOnParseError = false,
    now = Date.now,
  }: Readonly<PgStorageOptions<T>>) {
    this._pool = pool
    this._tableName = `"${tableName.replace(/"/g, '""')}"`
    this._schema = schema
    this._throwOnParseError = throwOnParseError
    this._now = now
  }

  // Methods

  // - Public

  /** Stores a value by key with optional TTL (in milliseconds). */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    await this._ensureTable()

    const expiresAt =
      ttl != null && ttl !== Number.POSITIVE_INFINITY ? new Date(this._now() + ttl) : null

    await this._pool.query(
      `
      INSERT INTO ${this._tableName} (key, value, expires_at)
      VALUES ($1, $2::jsonb, $3)
      ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, expires_at = $3
    `,
      [key, JSON.stringify(value), expiresAt]
    )
  }

  /** Gets a value by key. */
  async get(key: string): Promise<T | undefined> {
    await this._ensureTable()

    const result = await this._pool.query(
      `SELECT value, expires_at FROM ${this._tableName} WHERE key = $1`,
      [key]
    )

    const row = result.rows[0]
    if (row == null) return undefined

    const expiresAt = row.expires_at as Date | null
    if (expiresAt != null && this._now() >= expiresAt.getTime()) {
      await this.delete(key)
      return undefined
    }

    try {
      const value = row.value as unknown
      const parsedValue = this._schema?.parse(value) ?? (value as T)
      return parsedValue
    } catch (error) {
      if (this._throwOnParseError) throw error
      return undefined
    }
  }

  /** Deletes a value by key. */
  async delete(key: string): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName} WHERE key = $1`, [key])
  }

  /** Clears all entries in the storage table. */
  async clear(): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName}`)
  }

  // - Private

  /** Creates the table on first access. */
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
