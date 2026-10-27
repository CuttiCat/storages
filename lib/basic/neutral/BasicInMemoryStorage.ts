import type { DeepReadonly, MaybePromise } from "@cutticat/types"
import { entriesFromKeys, valuesFromKeys } from "../utils/iteration.js"
import { isUsableTtl } from "../utils/ttl.js"
import type { BasicStorage, BasicStorageSetOptions } from "../BasicStorage.js"

/** Options of {@link BasicInMemoryStorage}. */
export type BasicInMemoryStorageOptions<
  InputType = unknown,
  InternalType = InputType,
  OutputType = InternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> = {
  /** Turns a written value into the stored form. */
  toInternal: BasicInMemoryStorageToInternal<InputType, InternalType, SetOptionsType>
  /** Turns the stored form into a read value. */
  fromInternal: BasicInMemoryStorageFromInternal<InternalType, OutputType>
}

/**
 * Turns a written value into the stored form.
 *
 * @param value - Value passed to `set`.
 * @param options - Settings passed to `set`. `undefined` when that argument is omitted. `ttl` is
 * milliseconds.
 * @returns Stored form, or a promise of it.
 */
export type BasicInMemoryStorageToInternal<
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
export type BasicInMemoryStorageFromInternal<InternalType = unknown, OutputType = unknown> = (
  raw: InternalType
) => MaybePromise<OutputType>

/**
 * Key-value storage in memory.
 *
 * `toInternal` and `fromInternal` may return a promise. `toInternal` receives the options passed to
 * `set`, or `undefined` when that argument is omitted. A usable TTL is a timer started after the
 * value is stored. `get` does not read the deadline again. In Node.js the timer does not keep the
 * process alive. The runtime clamps a delay above 2^31−1 ms (about 24.8 days).
 */
export class BasicInMemoryStorage<
  InputType = unknown,
  InternalType = InputType,
  OutputType = InternalType,
  SetOptionsType extends BasicStorageSetOptions = BasicStorageSetOptions,
> implements BasicStorage<InputType, OutputType, SetOptionsType>
{
  // Fields

  // - Protected

  /** Turns a written value into the stored form. */
  protected readonly _toInternal: BasicInMemoryStorageToInternal<
    InputType,
    InternalType,
    SetOptionsType
  >

  /** Turns the stored form into a read value. */
  protected readonly _fromInternal: BasicInMemoryStorageFromInternal<InternalType, OutputType>

  // - Private

  private readonly _values: Map<string, InternalType> = new Map()
  private readonly _deleters: Map<string, ReturnType<typeof setTimeout>> = new Map()

  // Constructor

  /**
   * @param options - Codecs that convert values to and from the stored form.
   * @returns New in-memory storage.
   */
  constructor({
    toInternal,
    fromInternal,
  }: Readonly<BasicInMemoryStorageOptions<InputType, InternalType, OutputType, SetOptionsType>>) {
    this._toInternal = toInternal
    this._fromInternal = fromInternal
  }

  // Methods

  // - Public

  /** @inheritdoc */
  async get(key: string): Promise<OutputType | undefined> {
    const internal = this._values.get(key)
    return internal !== undefined ? await this._fromInternal(internal) : undefined
  }

  /** @inheritdoc */
  async set(key: string, value: InputType, options?: DeepReadonly<SetOptionsType>): Promise<void> {
    const internal = await this._toInternal(value, options)

    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.set(key, internal)

    const { ttl } = options ?? {}
    if (isUsableTtl(ttl)) {
      const newDeleter = setTimeout(() => {
        if (this._deleters.get(key) !== newDeleter) return

        this._values.delete(key)
        this._deleters.delete(key)
      }, ttl)

      unrefTimer(newDeleter)
      this._deleters.set(key, newDeleter)
    } else {
      this._deleters.delete(key)
    }

    // Node timers keep the process alive unless unref'd. Browsers return a number.
    function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
      if (typeof timer === "object" && typeof timer.unref === "function") timer.unref()
    }
  }

  /** @inheritdoc */
  async delete(key: string): Promise<void> {
    const oldDeleter = this._deleters.get(key)
    if (oldDeleter != null) clearTimeout(oldDeleter)

    this._values.delete(key)
    this._deleters.delete(key)
  }

  /** @inheritdoc */
  async clear(): Promise<void> {
    for (const deleter of this._deleters.values()) clearTimeout(deleter)
    this._values.clear()
    this._deleters.clear()
  }

  /** @inheritdoc */
  async *keys(): AsyncIterableIterator<string> {
    yield* [...this._values.keys()]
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
   * @param key - Storage key.
   * @returns Stored form, or `undefined` when the key is missing.
   */
  protected _getInternal(key: string): InternalType | undefined {
    return this._values.get(key)
  }
}
