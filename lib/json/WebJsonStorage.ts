import { ZodError } from "zod"
import type { FullyUndefinable } from "@cutticat/types"
import { JsonStorageEntrySchema, type JsonStorageEntry } from "./utils/schemas.js"
import { isUsableTtl } from "./utils/ttl.js"
import { SchemaJsonStorage, type SchemaJsonStorageOptions } from "./SchemaJsonStorage.js"

/** Options for creating WebJsonStorage. */
export type WebJsonStorageOptions<T = unknown> = {
  /** Browser storage, for example `localStorage` or `sessionStorage`. */
  storage: Storage
} & FullyUndefinable<{
  /**
   * Prefix prepended to every key, for example `app:cache:`.
   * Defaults to `""`, so `clear` matches every key.
   */
  prefix: string
  /** Clock used for expiry. Defaults to `Date.now`. */
  now: () => number
}> &
  Omit<SchemaJsonStorageOptions<T>, "prepareRaw">

/**
 * Adapter over a browser `Storage`.
 * Writes each value as a JSON envelope `{ value, expiresAt }`.
 * `clear` removes keys that start with the prefix.
 * The default prefix is empty, so `clear` matches every key.
 * A value that is not the envelope is removed on read.
 * Works with `localStorage`, `sessionStorage`, and any other `Storage`.
 *
 * @template T - Type of stored values (default `unknown`).
 *
 * @example
 * ```typescript
 * import { WebJsonStorage } from "@cutticat/storages/browser"
 *
 * const storage = new WebJsonStorage({ storage: localStorage, prefix: "app:" })
 * await storage.set("key", { id: 1 }, 60000)
 * ```
 */
export class WebJsonStorage<T = unknown> extends SchemaJsonStorage<T> {
  // Fields

  /** Browser storage used for commands. */
  private readonly _storage: Storage
  /** Prefix prepended to every key. */
  private readonly _prefix: string
  /** Clock used for expiry checks. */
  private readonly _now: () => number

  // Constructor

  /**
   * Creates a WebJsonStorage instance.
   *
   * @param options - Browser storage, key prefix, clock, and optional schema checked on read.
   */
  constructor({
    storage,
    prefix = "",
    now = Date.now,
    ...schemaOptions
  }: Readonly<WebJsonStorageOptions<T>>) {
    super({ ...schemaOptions, prepareRaw: raw => raw })

    this._storage = storage
    this._prefix = prefix
    this._now = now
  }

  // Methods

  /** @inheritdoc */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const expiresAt = isUsableTtl(ttl) ? this._now() + ttl : undefined
    const entry = (expiresAt != null ? { value, expiresAt } : { value }) satisfies JsonStorageEntry

    this._storage.setItem(this._fullKey(key), JSON.stringify(entry))
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    this._storage.removeItem(this._fullKey(key))
  }

  /** Deletes every key that starts with the storage prefix. */
  async clear(): Promise<void> {
    for (const key of this._prefixedKeys()) this._storage.removeItem(key)
  }

  // - Protected

  /** @inheritdoc */
  protected async _getRaw(key: string): Promise<unknown> {
    const fullKey = this._fullKey(key)
    const raw = this._storage.getItem(fullKey)
    if (raw == null) return undefined

    try {
      const entry = JsonStorageEntrySchema.parse(JSON.parse(raw))

      if (entry.expiresAt != null && this._now() >= entry.expiresAt) {
        this._storage.removeItem(fullKey)
        return undefined
      }

      return entry.value
    } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
        this._storage.removeItem(fullKey)
        if (this._throwOnParseError) throw error
        return undefined
      }

      throw error
    }
  }

  // - Private

  /**
   * Prefixes a storage key.
   *
   * @param key - Storage key.
   * @returns The key with the storage prefix.
   */
  private _fullKey(key: string): string {
    return `${this._prefix}${key}`
  }

  /**
   * Lists keys that belong to this storage.
   *
   * @returns Keys that start with the storage prefix.
   */
  private _prefixedKeys(): string[] {
    const keys: string[] = []

    for (let index = 0; index < this._storage.length; index++) {
      const storedKey = this._storage.key(index)
      if (storedKey?.startsWith(this._prefix)) keys.push(storedKey)
    }

    return keys
  }
}
