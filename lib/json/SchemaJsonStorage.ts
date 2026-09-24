import type { z } from "zod"
import type { FullyUndefinable } from "@cutticat/types"
import type { JsonStorage } from "./JsonStorage.js"

/** Options of {@link SchemaJsonStorage}. */
export type SchemaJsonStorageOptions<T = unknown> = FullyUndefinable<{
  /**
   * Zod schema applied after {@link SchemaJsonStorageOptions.prepareRaw}.
   * When omitted, the prepared value is returned as `T`.
   */
  schema: z.ZodSchema<T>
  /** When true, parse and schema errors are thrown. When omitted, they become `undefined`. */
  throwOnParseError: boolean
  /**
   * Turns the raw entry into the value the schema sees.
   * The default parses JSON strings and returns every other value unchanged.
   * Subclasses that already decoded the entry should pass an identity function.
   */
  prepareRaw: (raw: unknown) => unknown
}>

/**
 * Base for JSON storages that validate a value on read.
 *
 * A subclass loads the raw entry. This class prepares it, runs the optional Zod schema, and
 * returns `T`. `undefined` from {@link SchemaJsonStorage._getRaw} means the key is missing and
 * is not a parse error.
 *
 * @template T - Type of stored values (default `unknown`).
 */
export abstract class SchemaJsonStorage<T = unknown> implements JsonStorage<T> {
  // Fields

  /** Zod schema applied to the prepared value, when the subclass was given one. */
  protected readonly _schema: z.ZodSchema<T> | undefined

  /** Whether parse and schema errors are thrown instead of returned as `undefined`. */
  protected readonly _throwOnParseError: boolean

  /** Transforms the raw entry before schema validation. */
  protected readonly _prepareRaw: (raw: unknown) => unknown

  // Constructor

  /**
   * Creates a storage that validates values on read.
   *
   * @param options - Schema, parse-error behavior, and the raw-value transform.
   */
  constructor({
    schema,
    throwOnParseError = false,
    prepareRaw = raw => (typeof raw === "string" ? JSON.parse(raw) : raw),
  }: Readonly<SchemaJsonStorageOptions<T>>) {
    this._schema = schema
    this._throwOnParseError = throwOnParseError
    this._prepareRaw = prepareRaw
  }

  // Methods

  // - Public

  /**
   * Gets a value by key.
   *
   * @param key - Key to retrieve.
   * @returns The value, or `undefined` when the key is missing or the entry does not parse.
   */
  async get(key: string): Promise<T | undefined> {
    const raw = await this._getRaw(key)

    if (raw === undefined) return undefined

    try {
      const json = this._prepareRaw(raw)
      const value = this._schema?.parse(json) ?? (json as T)

      return value
    } catch (error) {
      if (this._throwOnParseError) throw error
      return undefined
    }
  }

  /** @inheritdoc */
  abstract set(key: string, value: T, ttl?: number): Promise<void>

  /** @inheritdoc */
  abstract delete(key: string): Promise<void>

  /** @inheritdoc */
  abstract clear(): Promise<void>

  // - Protected

  /**
   * Loads the raw entry for a key.
   * `undefined` means the key is missing. That result is not passed to
   * {@link SchemaJsonStorageOptions.prepareRaw}.
   *
   * @param key - Key to retrieve.
   */
  protected abstract _getRaw(key: string): Promise<unknown>
}
