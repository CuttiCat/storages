import type { DeepReadonly, FullyUndefinable, Simplify } from "@cutticat/types"
import { BasicFileStorage, type BasicFileStorageOptions } from "@/basic/node/BasicFileStorage.js"
import { BasicStorageEntrySchema } from "@/basic/utils/entries.js"
import { readStreamBytes } from "@/internal/streams.js"
import { JsonSchemaStorage, type JsonSchemaStorageOptions } from "../neutral/JsonSchemaStorage.js"

/**
 * Options of {@link JsonFileStorage}.
 *
 * Keeps the file fields of {@link BasicFileStorageOptions} except the codecs, `rootDir`, and the
 * path mappers. `rootDir` defaults to {@link JsonFileStorage.defaultRootDir}. `keyToPath` is
 * optional here. Schema fields come from {@link JsonSchemaStorageOptions}, except `storage`.
 */
export type JsonFileStorageOptions<ValueType = unknown> = Simplify<
  Omit<
    BasicFileStorageOptions<ValueType>,
    | "toInternal"
    | "fromInternal"
    | "serializeInternal"
    | "deserializeInternal"
    | "rootDir"
    | "keyToPath"
    | "pathToKey"
  > &
    FullyUndefinable<{
      /**
       * Directory that holds the files.
       *
       * Defaults to {@link JsonFileStorage.defaultRootDir}.
       */
      rootDir: string
      /**
       * Maps a key to a path relative to `rootDir`.
       *
       * Defaults to {@link JsonFileStorage.defaultKeyToPath}.
       */
      keyToPath: (key: string) => string
      /**
       * Maps a relative path back to a key.
       *
       * Defaults to {@link JsonFileStorage.defaultPathToKey}. Pass this with a custom `keyToPath`,
       * so `keys` yields keys that `get` accepts.
       */
      pathToKey: (relativePath: string) => string
    }> &
    Omit<JsonSchemaStorageOptions<ValueType>, "storage">
>

/**
 * One JSON file per key.
 *
 * The body is `{ value, expiresAt }`. A missing file is `undefined`. Invalid JSON throws, and
 * the file stays. A body without `value`, or with a non-number `expiresAt`, throws, and the file
 * stays. An expired entry is deleted on read. `clear` deletes `rootDir`. A value that fails
 * `schema` throws, and the file stays. `keys` walks `rootDir`, skips a file that does not
 * round-trip, and drops an expired file the same way `get` does, without checking `schema`. The
 * default `keyToPath` is reversible, so a listed key
 * is the one passed to `set`. `values` and `entries` read through `get`. When `rootDir` cannot be
 * read, `keys` yields nothing.
 */
export class JsonFileStorage<ValueType = unknown> extends JsonSchemaStorage<ValueType> {
  // Static

  /**
   * Default root: `.cutticat/storages/json-file` under the current working directory.
   *
   * @returns Directory path, read from `process.cwd` at call time.
   */
  static defaultRootDir(): string {
    return BasicFileStorage.createDefaultRootDir("json-file")
  }

  /**
   * Maps a key to a base64url file name with a `.json` suffix.
   *
   * The result is one file name, not a nested path. {@link defaultPathToKey} reads it back.
   *
   * @param key - Storage key.
   * @returns File name relative to `rootDir`.
   */
  static defaultKeyToPath(key: string): string {
    return BasicFileStorage.createDefaultKeyToPath(".json")(key)
  }

  /**
   * Reads a key from a base64url file name.
   *
   * Uses the file name without its last extension. Parent directories are ignored. This is the
   * inverse of {@link defaultKeyToPath}.
   *
   * @param relativePath - Path relative to `rootDir`.
   * @returns Decoded key.
   */
  static defaultPathToKey(relativePath: string): string {
    return BasicFileStorage.defaultPathToKey(relativePath)
  }

  // Constructor

  /**
   * @param options - Directory, path mapper, clock, and optional schema. Defaults to an empty
   * object.
   * @returns New JSON file storage.
   */
  constructor({
    rootDir = JsonFileStorage.defaultRootDir(),
    now,
    keyToPath = JsonFileStorage.defaultKeyToPath,
    pathToKey = JsonFileStorage.defaultPathToKey,
    ...schemaOptions
  }: Readonly<JsonFileStorageOptions<ValueType>> = {}) {
    super({
      storage: new BasicFileStorage<
        DeepReadonly<ValueType>,
        ValueType,
        { value: ValueType; stream: ReadableStream<Uint8Array> },
        ValueType
      >({
        rootDir,
        now,
        keyToPath,
        pathToKey,
        toInternal: value => value as ValueType,
        fromInternal: raw => raw.value,
        serializeInternal: entry => Buffer.from(JSON.stringify(entry)),
        deserializeInternal: async ({ stream }) => {
          const bytes = await readStreamBytes(stream)
          const buffer = Buffer.from(bytes)
          const string = buffer.toString()
          const json = JSON.parse(string)
          const entry = BasicStorageEntrySchema.parse(json)

          return {
            value: { value: entry.value as ValueType, stream },
            expiresAt: entry.expiresAt,
          }
        },
      }),
      ...schemaOptions,
    })
  }
}
