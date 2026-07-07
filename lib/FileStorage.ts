import { join, resolve } from "node:path"
import { rm } from "node:fs/promises"
import { z, ZodError } from "zod"
import { canAccess, ensureDirectoryExists, readJsonFile, writeJsonFile } from "@cutticat/fs-extras"
import type { FullyUndefinable } from "@cutticat/types"
import type { Storage } from "./Storage.js"

/** Options for creating FileStorage. */
export type FileStorageOptions<T = unknown> = {
  /** Root directory for storing files (created if needed) */
  rootDir: string
} & FullyUndefinable<{
  /** Optional Zod schema for validation on read */
  schema: z.ZodSchema<T>
  /** When true, throw on parse/validation errors instead of returning undefined */
  throwOnParseError: boolean
  /** When true, throw on file read errors instead of returning undefined */
  throwOnReadError: boolean
  /** Function to get the current time (default Date.now) */
  now: () => number
  /** Function to map a key to a file path */
  keyToPath: (key: string) => string
}>

/**
 * File system-based storage.
 * Stores each value in a separate JSON file. Keys are encoded as base64url for safe file names.
 * TTL is implemented via the expiresAt field; expired entries are removed on read.
 * Node.js only.
 *
 * @template T - Type of stored values (default unknown)
 *
 * @example
 * ```typescript
 * import { FileStorage } from "@cutticat/storages/node"
 *
 * const storage = new FileStorage({ rootDir: "./data/cache" })
 * await storage.set("key", { id: 1 }, 60000)
 * ```
 */
export class FileStorage<T = unknown> implements Storage<T> {
  // Fields

  private readonly _rootDir: string
  private readonly _entrySchema: z.ZodSchema<{ value: T; expiresAt?: number | undefined }>
  private readonly _throwOnParseError: boolean
  private readonly _throwOnReadError: boolean
  private readonly _now: () => number
  private readonly _keyToPath: (key: string) => string

  // Constructor

  /**
   * Creates a FileStorage instance.
   *
   * @param options - Options with the root directory path
   */
  constructor({
    rootDir,
    schema,
    throwOnParseError = false,
    throwOnReadError = false,
    now = Date.now,
    keyToPath = key => {
      const safe = Buffer.from(key, "utf-8").toString("base64url")
      return join(this._rootDir, `${safe}.json`)
    },
  }: Readonly<FileStorageOptions<T>>) {
    this._rootDir = resolve(rootDir)
    this._entrySchema = z.object({ value: schema ?? z.any(), expiresAt: z.number().optional() })
    this._throwOnParseError = throwOnParseError
    this._throwOnReadError = throwOnReadError
    this._now = now
    this._keyToPath = keyToPath
  }

  // Methods

  /** Stores a value by key with optional TTL (in milliseconds). */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const expiresAt =
      ttl != null && ttl !== Number.POSITIVE_INFINITY ? this._now() + ttl : undefined

    const entry = expiresAt != null ? { value, expiresAt } : { value }
    const filePath = this._keyToPath(key)

    await ensureDirectoryExists(this._rootDir)
    await writeJsonFile(filePath, entry)
  }

  /** Gets a value by key. */
  async get(key: string): Promise<T | undefined> {
    const filePath = this._keyToPath(key)

    if (!(await canAccess(filePath))) return undefined

    try {
      const entry = await readJsonFile(filePath)
      const { value, expiresAt } = this._entrySchema.parse(entry)

      if (expiresAt != null && this._now() >= expiresAt) {
        await rm(filePath, { force: true })
        return undefined
      }

      return value
    } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError) {
        if (this._throwOnParseError) throw error
        return undefined
      }

      if (this._throwOnReadError) throw error
      return undefined
    }
  }

  /** Deletes a value by key. */
  async delete(key: string): Promise<void> {
    const filePath = this._keyToPath(key)
    await rm(filePath, { force: true })
  }

  /** Clears all files in the storage root directory. */
  async clear(): Promise<void> {
    await rm(this._rootDir, { recursive: true, force: true })
  }
}
