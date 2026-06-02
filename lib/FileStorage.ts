import { join, resolve } from "node:path"
import { rm } from "node:fs/promises"
import { z, ZodError } from "zod"
import { canAccess, ensureDirectoryExists, readJsonFile, writeJsonFile } from "@cutticat/fs-extras"
import type { FullyUndefinable } from "@cutticat/types"
import type { Storage } from "./Storage.js"

/** Опции для создания FileStorage. */
export type FileStorageOptions<T = unknown> = {
  /** Корневая директория для хранения файлов (создаётся при необходимости) */
  rootDir: string
} & FullyUndefinable<{
  /** Опциональная Zod-схема для валидации при чтении */
  schema: z.ZodSchema<T>
  /** Если true, при ошибке парсинга/валидации выбрасывать ошибку вместо возврата undefined */
  throwOnParseError: boolean
  /** Если true, при ошибке чтения файла выбрасывать ошибку вместо возврата undefined */
  throwOnReadError: boolean
  /** Функция для получения текущего времени (по умолчанию Date.now) */
  now: () => number
  /** Функция для преобразования ключа в путь к файлу */
  keyToPath: (key: string) => string
}>

/**
 * Хранилище на основе файловой системы.
 * Сохраняет каждое значение в отдельный JSON-файл. Ключи кодируются в base64url для безопасности имён файлов.
 * TTL реализован через поле expiresAt; при чтении истёкшие записи удаляются.
 * Работает только в Node.js.
 *
 * @template T - Тип хранимых значений (по умолчанию unknown)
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
   * Создаёт экземпляр FileStorage.
   *
   * @param options - Опции с путём к корневой директории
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

  /** Сохраняет значение по ключу с опциональным TTL (в миллисекундах). */
  async set(key: string, value: T, ttl?: number): Promise<void> {
    const expiresAt =
      ttl != null && ttl !== Number.POSITIVE_INFINITY ? this._now() + ttl : undefined

    const entry = expiresAt != null ? { value, expiresAt } : { value }
    const filePath = this._keyToPath(key)

    await ensureDirectoryExists(this._rootDir)
    await writeJsonFile(filePath, entry)
  }

  /** Получает значение по ключу. */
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

  /** Удаляет значение по ключу. */
  async delete(key: string): Promise<void> {
    const filePath = this._keyToPath(key)
    await rm(filePath, { force: true })
  }

  /** Очищает все файлы в корневой директории хранилища. */
  async clear(): Promise<void> {
    await rm(this._rootDir, { recursive: true, force: true })
  }
}
