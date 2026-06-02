import type { z } from "zod"
import type { Pool } from "pg"
import type { FullyUndefinable } from "@cutticat/types"
import type { Storage } from "./Storage.js"

/** Опции для создания PgStorage. */
export type PgStorageOptions<T = unknown> = {
  /** Пул соединений PostgreSQL (из пакета pg) */
  pool: Pool
} & FullyUndefinable<{
  /** Имя таблицы */
  tableName: string
  /** Опциональная Zod-схема для валидации при чтении */
  schema: z.ZodSchema<T>
  /** Если true, при ошибке парсинга/валидации выбрасывать ошибку вместо возврата undefined */
  throwOnParseError: boolean
  /** Функция для получения текущего времени (по умолчанию Date.now, полезна для тестов) */
  now: () => number
}>

/**
 * Хранилище на основе PostgreSQL.
 * Использует таблицу с колонками key, value (jsonb), expires_at.
 * Сериализует значения в JSON при записи, десериализует при чтении.
 * Опционально валидирует через Zod-схему.
 * Требует peer dependency `pg`.
 *
 * @template T - Тип хранимых значений (по умолчанию unknown)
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
   * Создаёт экземпляр PgStorage.
   *
   * @param options - Опции с пулом, именем таблицы и опциональной Zod-схемой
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

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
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

  /** Получает значение по ключу. */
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

  /** Удаляет значение по ключу. */
  async delete(key: string): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName} WHERE key = $1`, [key])
  }

  /** Очищает все записи в таблице хранилища. */
  async clear(): Promise<void> {
    await this._ensureTable()
    await this._pool.query(`DELETE FROM ${this._tableName}`)
  }

  // - Private

  /** Создаёт таблицу при первом обращении. */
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
