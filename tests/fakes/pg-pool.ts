import type { Pool, QueryResult } from "pg"

type Row = { key: string; value: unknown; expires_at: Date | number | string | null }

/**
 * In-memory `pg` pool.
 * `injectRow` plants a row without SQL so tests can store values that fail the storage schema.
 */
export type FakePgPool = Pool & {
  /**
   * Inserts a row directly, skipping SQL.
   *
   * @param key - Row key.
   * @param value - Stored value.
   * @param expiresAt - `Date`, epoch milliseconds, a date string, or `null`. Defaults to no expiry.
   */
  injectRow(key: string, value: unknown, expiresAt?: Date | number | string | null): void
}

/** Returns an in-memory pool for PgJsonStorage tests. */
export function createFakePgPool(): FakePgPool {
  const data = new Map<string, Row>()

  return {
    /**
     * Runs the SQL patterns PgJsonStorage sends.
     *
     * @param text - SQL text.
     * @param values - Bound parameters.
     */
    async query(text: string, values?: unknown[]): Promise<QueryResult<Record<string, unknown>>> {
      const normalized = text.replace(/\s+/g, " ").trim()

      if (normalized.startsWith("CREATE TABLE"))
        return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] }

      if (normalized.startsWith("INSERT INTO") && normalized.includes("ON CONFLICT")) {
        const key = values?.[0] as string
        const value = JSON.parse(values?.[1] as string)
        const expiresAt = values?.[2] as Date | null

        data.set(key, { key, value, expires_at: expiresAt })

        return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] }
      }

      if (normalized.startsWith("SELECT") && normalized.includes("WHERE key = $1")) {
        const key = values?.[0] as string
        const row = data.get(key)

        if (row == null) return { rows: [], rowCount: 0, command: "SELECT", oid: 0, fields: [] }

        return {
          rows: [{ value: row.value, expires_at: row.expires_at }],
          rowCount: 1,
          command: "SELECT",
          oid: 0,
          fields: [],
        }
      }

      if (normalized.startsWith("DELETE FROM") && normalized.includes("WHERE key = $1")) {
        const key = values?.[0] as string
        data.delete(key)
        return { rows: [], rowCount: 1, command: "DELETE", oid: 0, fields: [] }
      }

      if (normalized.startsWith("DELETE FROM") && !normalized.includes("WHERE")) {
        data.clear()
        return { rows: [], rowCount: data.size, command: "DELETE", oid: 0, fields: [] }
      }

      return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] }
    },

    /** @inheritdoc */
    injectRow(key: string, value: unknown, expiresAt: Date | number | string | null = null): void {
      data.set(key, { key, value, expires_at: expiresAt })
    },
  } as unknown as FakePgPool
}
