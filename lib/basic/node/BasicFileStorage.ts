import { randomBytes } from "node:crypto"
import { createReadStream, createWriteStream } from "node:fs"
import { readdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { basename, dirname, join, parse, relative, resolve } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream as NodeWebStream } from "node:stream/web"
import { canAccess, ensureDirectoryExists, isPathInside } from "@cutticat/fs-extras"
import type { DeepReadonly, FullyUndefinable, MaybePromise } from "@cutticat/types"
import type { BasicStorageEntry } from "../utils/entries.ts"
import { entriesFromKeys, valuesFromKeys } from "../utils/iteration.ts"
import { expiresAtFromTtl } from "../utils/ttl.ts"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.ts"

/** Options of {@link BasicFileStorage}. */
export type BasicFileStorageOptions<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType extends BasicFileStorageOutputInternal = BasicFileStorageOutputInternal,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /** Turns a written value into the stored form. */
  toInternal: BasicFileStorageToInternal<InputType, InputInternalType, SetOptionsType>
  /** Turns the stored form into a read value. */
  fromInternal: BasicFileStorageFromInternal<OutputInternalType, OutputType>
  /** Writes one stored entry as file bytes. */
  serializeInternal: BasicFileStorageSerializeInternal<InputInternalType>
  /** Reads one stored entry from a file. */
  deserializeInternal: BasicFileStorageDeserializeInternal<OutputInternalType>
  /**
   * Maps a key to a path relative to `rootDir`.
   *
   * This class resolves the result under `rootDir`. A path that leaves that directory throws.
   */
  keyToPath: (key: string) => string
  /** Directory that holds the files. */
  rootDir: string
} & FullyUndefinable<{
  /**
   * Maps a path relative to `rootDir` back to a key.
   *
   * Defaults to {@link BasicFileStorage.defaultPathToKey}. `keys` skips a file when `keyToPath`
   * does not point back at that file. A custom `keyToPath` needs its own `pathToKey`.
   */
  pathToKey: (relativePath: string) => string
  /**
   * Clock in milliseconds.
   *
   * Defaults to `Date.now`.
   */
  now: () => number
}>

/**
 * Turns a written value into the stored form.
 *
 * @param value - Value passed to `set`.
 * @param options - Settings passed to `set`. `undefined` when that argument is omitted. `ttl` is
 * milliseconds.
 * @returns Stored form, or a promise of it.
 */
export type BasicFileStorageToInternal<
  InputType = unknown,
  InternalType = InputType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = (value: InputType, options?: DeepReadonly<SetOptionsType>) => MaybePromise<InternalType>

/**
 * Turns the stored form into a read value.
 *
 * @param raw - Stored form produced by `toInternal`.
 * @returns Read value, or a promise of it.
 */
export type BasicFileStorageFromInternal<InternalType = unknown, OutputType = unknown> = (
  raw: InternalType
) => MaybePromise<OutputType>

/**
 * Turns a stored entry into data for `writeFile`.
 *
 * `entry.value` is the form produced by `toInternal`. This class sets `expiresAt`. The result is
 * passed to `writeFile`. A web byte stream is turned into a Node stream first. The class writes a
 * temporary file in the same directory and renames it into place. A failed write removes that
 * temporary file and leaves the previous file.
 *
 * @param entry - Internal value and optional expiry.
 * @returns Data accepted by `writeFile`, or a web byte stream.
 */
export type BasicFileStorageSerializeInternal<InternalType = unknown> = (
  entry: Readonly<BasicStorageEntry<InternalType>>
) => MaybePromise<Parameters<typeof writeFile>[1] | ReadableStream<Uint8Array>>

/**
 * Minimum shape of a value read from a file.
 *
 * A read type may add its own fields. `stream` closes the file when cancelled.
 * {@link BasicFileStorage} cancels it when `keys` or an expired read drops the value. `get` leaves
 * it open. A codec that reads the stream to the end releases its reader before returning: `cancel`
 * throws while a reader holds the lock.
 */
export type BasicFileStorageOutputInternal = {
  /** Web byte stream that closes the file when cancelled. */
  stream: ReadableStream<Uint8Array>
}

/**
 * One file opened for reading.
 *
 * `path` is absolute. `stream` is the file. `byteLength` is its size. The decoded value keeps a
 * web byte stream that closes this file.
 */
export type BasicFileStorageRead = {
  /** Absolute path of the file. */
  path: string
  /** File contents. */
  stream: ReadableStream<Uint8Array>
  /** Byte length of the file. */
  byteLength: number
}

/**
 * Turns a file into a stored entry.
 *
 * `entry.value` is the form consumed by `fromInternal` and includes its web byte stream. This class
 * reads `expiresAt` and cancels that stream when it drops the value.
 *
 * @param file - Open file, its absolute path, and its size.
 * @returns The stored entry, or a promise of it.
 */
export type BasicFileStorageDeserializeInternal<
  InternalType extends BasicFileStorageOutputInternal = BasicFileStorageOutputInternal,
> = (file: Readonly<BasicFileStorageRead>) => MaybePromise<BasicStorageEntry<InternalType>>

/**
 * Key-value files on disk.
 *
 * `toInternal` and `fromInternal` may return a promise. `toInternal` receives the options passed to
 * `set`, or `undefined` when that argument is omitted. This class builds `{ value, expiresAt }`
 * from that stored form. `serializeInternal` and `deserializeInternal` choose the file contents.
 * The read form carries a web byte stream, and this class cancels it when `keys` or an expired
 * read drops the value. A missing file is `undefined`. A decode error throws, and the file stays.
 * An expired entry is deleted on read. `clear` deletes `rootDir`. `keys` walks `rootDir`, including
 * nested files, skips a file whose path does not round-trip through `keyToPath`, and drops an
 * expired entry the same way `get` does. When `rootDir` cannot be read, `keys` yields nothing.
 */
export class BasicFileStorage<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType extends BasicFileStorageOutputInternal = BasicFileStorageOutputInternal,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Static

  /**
   * Builds a root directory under the current working directory.
   *
   * The path is `.cutticat/storages/<name>`. `name` is one path segment.
   *
   * @param name - Directory name under `.cutticat/storages`.
   * @returns Directory path, read from `process.cwd` at call time.
   */
  static createDefaultRootDir(name: string): string {
    return join(process.cwd(), ".cutticat", "storages", name)
  }

  /**
   * Maps a key to a base64url file name with `extension`.
   *
   * `extension` includes the dot, as in `.json`. The result is one file name, not a nested path.
   *
   * @param extension - Suffix appended to the encoded key.
   * @returns Mapper from a key to a file name.
   */
  static createDefaultKeyToPath(extension: string): (key: string) => string {
    return key => `${Buffer.from(key, "utf-8").toString("base64url")}${extension}`
  }

  /**
   * Reads a key from a base64url file name.
   *
   * Uses the file name without its last extension. Parent directories are ignored. This is the
   * inverse of {@link createDefaultKeyToPath}.
   *
   * @param relativePath - Path relative to `rootDir`.
   * @returns Decoded key.
   */
  static defaultPathToKey(relativePath: string): string {
    return Buffer.from(parse(relativePath).name, "base64url").toString("utf-8")
  }

  // Fields

  /** Turns a written value into the stored form. */
  protected readonly _toInternal: BasicFileStorageToInternal<
    InputType,
    InputInternalType,
    SetOptionsType
  >

  /** Turns the stored form into a read value. */
  protected readonly _fromInternal: BasicFileStorageFromInternal<OutputInternalType, OutputType>

  /** Writes one stored entry as file bytes. */
  protected readonly _serializeInternal: BasicFileStorageSerializeInternal<InputInternalType>

  /** Reads one stored entry from a file. */
  protected readonly _deserializeInternal: BasicFileStorageDeserializeInternal<OutputInternalType>

  /** Directory that holds the files. */
  protected readonly _rootDir: string

  /** Maps a key to a path relative to {@link _rootDir}. */
  protected readonly _keyToPath: (key: string) => string

  /** Maps a path relative to {@link _rootDir} back to a key. */
  protected readonly _pathToKey: (relativePath: string) => string

  /** Clock in milliseconds. */
  protected readonly _now: () => number

  // Constructor

  /**
   * @param options - Codecs, path mapper, directory, and clock.
   * @returns New file storage.
   */
  constructor({
    toInternal,
    fromInternal,
    serializeInternal,
    deserializeInternal,
    rootDir,
    keyToPath,
    pathToKey = BasicFileStorage.defaultPathToKey,
    now = Date.now,
  }: Readonly<
    BasicFileStorageOptions<
      InputType,
      InputInternalType,
      OutputInternalType,
      OutputType,
      SetOptionsType
    >
  >) {
    this._toInternal = toInternal
    this._fromInternal = fromInternal
    this._serializeInternal = serializeInternal
    this._deserializeInternal = deserializeInternal
    this._rootDir = resolve(rootDir)
    this._keyToPath = keyToPath
    this._pathToKey = pathToKey
    this._now = now
  }

  // Methods

  // - Public

  /** @inheritdoc */
  async get(key: string): Promise<OutputType | undefined> {
    const internal = await this._getInternal(key)
    return internal !== undefined ? await this._fromInternal(internal) : undefined
  }

  /** @inheritdoc */
  async set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void> {
    const internal = await this._toInternal(value, options)
    const entry = { value: internal, expiresAt: expiresAtFromTtl(options?.ttl, this._now()) }
    const raw = await this._serializeInternal(entry)
    const filePath = this._filePath(key)
    const dirPath = dirname(filePath)

    await ensureDirectoryExists(dirPath)
    const tempPath = join(dirPath, `.${basename(filePath)}.${randomBytes(8).toString("hex")}`)

    try {
      if (raw instanceof ReadableStream) {
        await pipeline(
          Readable.fromWeb(raw as NodeWebStream<Uint8Array>),
          createWriteStream(tempPath)
        )
      } else {
        await writeFile(tempPath, raw)
      }

      await rename(tempPath, filePath)
    } catch (error) {
      await rm(tempPath, { force: true })
      throw error
    }
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    await rm(this._filePath(key), { force: true })
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    await rm(this._rootDir, { recursive: true, force: true })
  }

  /** @inheritdoc */
  async *keys(): AsyncIterableIterator<string> {
    if (!(await canAccess(this._rootDir))) return

    const entries = await readdir(this._rootDir, { recursive: true, withFileTypes: true })

    for (const entry of entries) {
      if (!entry.isFile()) continue

      const path = join(entry.parentPath, entry.name)
      const fullPath = relative(this._rootDir, path)
      const key = this._pathToKey(fullPath)
      const recreatedPath = this._keyToPath(key)
      const recreatedFullPath = resolve(this._rootDir, recreatedPath)
      if (recreatedFullPath !== path) continue

      const internal = await this._getInternal(key)
      if (internal === undefined) continue

      await internal.stream.cancel()
      yield key
    }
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
   * Returns the stored form for `key`.
   *
   * A missing file is `undefined`. An expired entry is deleted, and this method returns
   * `undefined`. A decode error throws, and the file stays.
   *
   * @param key - Storage key.
   * @returns Stored form, or `undefined` when the file is missing or the entry is expired.
   */
  protected async _getInternal(key: string): Promise<OutputInternalType | undefined> {
    const filePath = this._filePath(key)

    try {
      const { size } = await stat(filePath)
      const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>

      try {
        const entry = await this._deserializeInternal({ path: filePath, stream, byteLength: size })
        if (entry.expiresAt != null && this._now() >= entry.expiresAt) {
          await entry.value.stream.cancel()
          await rm(filePath, { force: true })
          return undefined
        }

        return entry.value
      } catch (error) {
        await stream.cancel(error).catch(() => {})
        throw error
      }
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT")
        return undefined

      throw error
    }
  }

  /**
   * Returns the absolute path for `key`.
   *
   * @param key - Storage key.
   * @returns Path under the root directory.
   * @throws When `keyToPath` resolves outside the root directory.
   */
  protected _filePath(key: string): string {
    const filePath = resolve(this._rootDir, this._keyToPath(key))

    if (!isPathInside(filePath, this._rootDir))
      throw new Error(`Key "${key}" resolves outside the root directory`)

    return filePath
  }
}
