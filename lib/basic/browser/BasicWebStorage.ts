import type { DeepReadonly, FullyUndefinable, MaybePromise } from "@cutticat/types"
import type { BasicStorageEntry } from "../utils/entries.ts"
import { entriesFromKeys, valuesFromKeys } from "../utils/iteration.ts"
import { expiresAtFromTtl } from "../utils/ttl.ts"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.ts"

/** Options of {@link BasicWebStorage}. */
export type BasicWebStorageOptions<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType = InputInternalType,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /** Turns a written value into the stored form. */
  toInternal: BasicWebStorageToInternal<InputType, InputInternalType, SetOptionsType>
  /** Turns the stored form into a read value. */
  fromInternal: BasicWebStorageFromInternal<OutputInternalType, OutputType>
  /** Writes one stored entry as a browser string. */
  serializeInternal: BasicWebStorageSerializeInternal<InputInternalType>
  /** Reads one stored entry from a browser string. */
  deserializeInternal: BasicWebStorageDeserializeInternal<OutputInternalType>
  /**
   * Prepended to every key.
   *
   * An explicit empty prefix makes `clear` wipe the whole storage.
   */
  prefix: string
} & FullyUndefinable<{
  /**
   * Browser storage, or the same shape.
   *
   * Defaults to `localStorage`.
   */
  webStorage: Storage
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
export type BasicWebStorageToInternal<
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
export type BasicWebStorageFromInternal<InternalType = unknown, OutputType = unknown> = (
  raw: InternalType
) => MaybePromise<OutputType>

/**
 * Turns a stored entry into a browser string.
 *
 * `entry.value` is the form produced by `toInternal`. This class sets `expiresAt`.
 *
 * @param entry - Internal value and optional expiry.
 * @returns String to store, or a promise of it.
 */
export type BasicWebStorageSerializeInternal<InternalType = unknown> = (
  entry: Readonly<BasicStorageEntry<InternalType>>
) => MaybePromise<string>

/**
 * Turns a browser string into a stored entry.
 *
 * `entry.value` is the form consumed by `fromInternal`. This class reads `expiresAt`.
 *
 * @param raw - Stored string.
 * @returns The stored entry, or a promise of it.
 */
export type BasicWebStorageDeserializeInternal<InternalType = unknown> = (
  raw: string
) => MaybePromise<BasicStorageEntry<InternalType>>

/**
 * Key-value adapter over a browser `Storage`.
 *
 * `toInternal` and `fromInternal` may return a promise. `toInternal` receives the options passed to
 * `set`, or `undefined` when that argument is omitted. This class builds `{ value, expiresAt }`
 * from that stored form. `serializeInternal` and `deserializeInternal` choose the string. `clear`
 * removes keys that start with `prefix`. `keys` lists that prefix and drops an expired entry the
 * same way `get` does. A decode error throws, and the value stays.
 */
export class BasicWebStorage<
  InputType = unknown,
  InputInternalType = InputType,
  OutputInternalType = InputInternalType,
  OutputType = OutputInternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Static

  /**
   * Builds a key prefix.
   *
   * The prefix is `cutticat:storages:<name>:`, including the trailing colon.
   *
   * @param name - Segment after `cutticat:storages:`.
   * @returns Prefix.
   */
  static createDefaultPrefix(name: string): string {
    return `cutticat:storages:${name}:`
  }

  // Fields

  /** Turns a written value into the stored form. */
  protected readonly _toInternal: BasicWebStorageToInternal<
    InputType,
    InputInternalType,
    SetOptionsType
  >

  /** Turns the stored form into a read value. */
  protected readonly _fromInternal: BasicWebStorageFromInternal<OutputInternalType, OutputType>

  /** Writes one stored entry as a browser string. */
  protected readonly _serializeInternal: BasicWebStorageSerializeInternal<InputInternalType>

  /** Reads one stored entry from a browser string. */
  protected readonly _deserializeInternal: BasicWebStorageDeserializeInternal<OutputInternalType>

  /** Browser storage, or the same shape. */
  protected readonly _webStorage: Storage

  /** Prepended to every key. */
  protected readonly _prefix: string

  /** Clock in milliseconds. */
  protected readonly _now: () => number

  // Constructor

  /**
   * @param options - Codecs, storage, prefix, and clock.
   * @returns New browser storage.
   */
  constructor({
    toInternal,
    fromInternal,
    serializeInternal,
    deserializeInternal,
    webStorage = localStorage,
    prefix,
    now = Date.now,
  }: Readonly<
    BasicWebStorageOptions<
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
    this._webStorage = webStorage
    this._prefix = prefix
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
    const rawEntry = await this._serializeInternal(entry)
    this._webStorage.setItem(this._fullKey(key), rawEntry)
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    this._webStorage.removeItem(this._fullKey(key))
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    if (this._prefix.length > 0) {
      for (const key of this._prefixedKeys()) this._webStorage.removeItem(key)
    } else {
      this._webStorage.clear()
    }
  }

  /** @inheritdoc */
  async *keys(): AsyncIterableIterator<string> {
    for (const key of this._keys()) if ((await this._getInternal(key)) !== undefined) yield key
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
   * A missing key is `undefined`. An expired entry is deleted, and this method returns `undefined`.
   * A decode error throws, and the string stays.
   *
   * @param key - Storage key.
   * @returns Stored form, or `undefined` when the key is missing or expired.
   */
  protected async _getInternal(key: string): Promise<OutputInternalType | undefined> {
    const fullKey = this._fullKey(key)
    const raw = this._webStorage.getItem(fullKey)
    if (raw == null) return undefined

    const entry = await this._deserializeInternal(raw)
    if (entry.expiresAt != null && this._now() >= entry.expiresAt) {
      this._webStorage.removeItem(fullKey)
      return undefined
    }

    return entry.value
  }

  /**
   * Returns the key stored in the browser storage.
   *
   * @param key - Storage key.
   * @returns Key with the prefix.
   */
  protected _fullKey(key: string): string {
    return `${this._prefix}${key}`
  }

  /**
   * Lists stored keys without the prefix.
   *
   * @returns Keys this storage owns.
   */
  protected _keys(): string[] {
    return this._prefixedKeys().map(storedKey => storedKey.slice(this._prefix.length))
  }

  /**
   * Lists browser keys that start with the prefix.
   *
   * @returns Keys as stored in the browser storage.
   */
  protected _prefixedKeys(): string[] {
    const keys: string[] = []

    for (let index = 0; index < this._webStorage.length; index++) {
      const storedKey = this._webStorage.key(index)
      if (storedKey?.startsWith(this._prefix)) keys.push(storedKey)
    }

    return keys
  }
}
