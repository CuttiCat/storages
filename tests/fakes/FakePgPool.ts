import type { QueryResult } from "pg"

type Row = { key: string; value: unknown; expires_at: Date | null }

/**
 * In-memory fake pg Pool for testing PgJsonStorage without a real PostgreSQL.
 * Implements query() for the SQL patterns used by PgJsonStorage.
 */
export class FakePgPool {
  private readonly _data = new Map<string, Row>()

  async query(text: string, values?: unknown[]): Promise<QueryResult<Record<string, unknown>>> {
    const normalized = text.replace(/\s+/g, " ").trim()

    if (normalized.startsWith("CREATE TABLE")) {
      return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] }
    }

    if (normalized.startsWith("INSERT INTO") && normalized.includes("ON CONFLICT")) {
      const key = values?.[0] as string
      const value = JSON.parse(values?.[1] as string)
      const expiresAt = values?.[2] as Date | null
      this._data.set(key, { key, value, expires_at: expiresAt })
      return { rows: [], rowCount: 1, command: "INSERT", oid: 0, fields: [] }
    }

    if (normalized.startsWith("SELECT") && normalized.includes("WHERE key = $1")) {
      const key = values?.[0] as string
      const row = this._data.get(key)
      if (row == null) {
        return { rows: [], rowCount: 0, command: "SELECT", oid: 0, fields: [] }
      }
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
      this._data.delete(key)
      return { rows: [], rowCount: 1, command: "DELETE", oid: 0, fields: [] }
    }

    if (normalized.startsWith("DELETE FROM") && !normalized.includes("WHERE")) {
      this._data.clear()
      return { rows: [], rowCount: this._data.size, command: "DELETE", oid: 0, fields: [] }
    }

    return { rows: [], rowCount: 0, command: "", oid: 0, fields: [] }
  }

  /** Injects a row directly (for tests with invalid data). */
  injectRow(key: string, value: unknown, expiresAt: Date | null = null): void {
    this._data.set(key, { key, value, expires_at: expiresAt })
  }
}

/** Returns FakePgPool for use with PgJsonStorage. Cast to Pool when passing to PgJsonStorage. */
export function createFakePgPool(): FakePgPool {
  return new FakePgPool()
}
