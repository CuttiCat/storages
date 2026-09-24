import { rm } from "node:fs/promises"
import { join, resolve } from "node:path"
import { ZodError } from "zod"
import { canAccess, ensureDirectoryExists, readJsonFile, writeJsonFile } from "@cutticat/fs-extras"
import type { FullyUndefinable } from "@cutticat/types"
import { JsonStorageEntrySchema, type JsonStorageEntry } from "./utils/schemas.js"
import { isUsableTtl } from "./utils/ttl.js"
import { SchemaJsonStorage, type SchemaJsonStorageOptions } from "./SchemaJsonStorage.js"

/** Options for creating FileJsonStorage. */
export type FileJsonStorageOptions<T = unknown> = {
  /** Root directory for the JSON files. Created when a value is stored. */
  rootDir: string
} & FullyUndefinable<{
  /** When true, file read errors are thrown. When omitted, they become `undefined`. */
  throwOnReadError: boolean
  /** Clock used for expiry. Defaults to `Date.now`. */
  now: () => number
  /** Maps a key to a file path. The default encodes the key as base64url. */
  keyToPath: (key: string) => string
}> &
  Omit<SchemaJsonStorageOptions<T>, "prepareRaw">

/**
 * File system-based storage.
 * Stores each value in its own JSON file. The default file name is the key encoded as base64url.
 * Each file is an envelope `{ value, expiresAt }`. Expiry and a broken envelope are removed on read.
 * `clear` deletes `rootDir`.
 * Node.js only.
 *
 * @template T - Type of stored values (default `unknown`).
 *
 * @example
 * ```typescript
 * import { FileJsonStorage } from "@cutticat/storages/node"
 *
 * const storage = new FileJsonStorage({ rootDir: "./data/cache" })
 * await storage.set("key", { id: 1 }, 60000)
 * ```
 */
export class FileJsonStorage<T = unknown> extends SchemaJsonStorage<T> {
  // Fields

  /** Resolved root directory. */
  private readonly _rootDir: string
  /** Whether file read errors are thrown. */
  private readonly _throwOnReadError: boolean
  /** Clock used for expiry checks. */
  private readonly _now: () => number
  /** Maps a key to a file path. */
  private readonly _keyToPath: (key: string) => string

  // Constructor

  /**
   * Creates a FileJsonStorage instance.
   *
   * @param options - Root directory, read-error behavior, clock, key mapping, and optional schema.
   */
  constructor({
    rootDir,
    throwOnReadError = false,
    now = Date.now,
    keyToPath = key => {
      const safeKey = Buffer.from(key, "utf-8").toString("base64url")
      return join(this._rootDir, `${safeKey}.json`)
    },
    ...schemaOptions
  }: Readonly<FileJsonStorageOptions<T>>) {
    super({ ...schemaOptions, prepareRaw: raw => raw })

    this._rootDir = resolve(rootDir)
    this._throwOnReadError = throwOnReadError
    this._now = now
    this._keyToPath = keyToPath
  }

  // Methods

  /** @inheritdoc */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const expiresAt = isUsableTtl(ttl) ? this._now() + ttl : undefined
    const entry = (expiresAt != null ? { value, expiresAt } : { value }) satisfies JsonStorageEntry
    const filePath = this._keyToPath(key)

    await ensureDirectoryExists(this._rootDir)
    await writeJsonFile(filePath, entry)
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await rm(this._keyToPath(key), { force: true })
  }

  /**
   * Deletes the root directory and everything inside it.
   * A custom `keyToPath` that writes outside `rootDir` is left in place.
   */
  async clear(): Promise<void> {
    await rm(this._rootDir, { recursive: true, force: true })
  }

  // - Protected

  /** @inheritdoc */
  protected async _getRaw(key: string): Promise<unknown> {
    const filePath = this._keyToPath(key)
    if (!(await canAccess(filePath))) return undefined

    try {
      const entry = JsonStorageEntrySchema.parse(await readJsonFile(filePath))

      if (entry.expiresAt != null && this._now() >= entry.expiresAt) {
        await rm(filePath, { force: true })
        return undefined
      }

      return entry.value
    } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
        await rm(filePath, { force: true })
        if (this._throwOnParseError) throw error
        return undefined
      }

      if (this._throwOnReadError) throw error
      return undefined
    }
  }
}
