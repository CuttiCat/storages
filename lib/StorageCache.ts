import { z } from "zod"
import type { DeepReadonly, FullyUndefinable, Logger } from "@moontalk/types"
import { InMemoryStorage } from "./InMemoryStorage.js"
import type { Storage } from "./Storage.js"

/**
 * Опции для создания StorageCache.
 *
 * @template KeyType - Тип ключа для кэша
 * @template ValueType - Тип значения, хранимого в кэше
 */
export type StorageCacheOptions<KeyType = unknown, ValueType = unknown> = FullyUndefinable<{
  /** Функция для генерации ключа кэша. По умолчанию использует JSON.stringify. */
  getStorageKey: GetStorageCacheKey<KeyType>
  /** Хранилище для кэша. По умолчанию создаётся новый InMemoryStorage. */
  storage: Storage
  /** Время жизни кэша в миллисекундах. По умолчанию 1 час. */
  ttl: number
  /** Схема для валидации значений при чтении из кэша. По умолчанию z.unknown(). */
  schema: z.ZodSchema<ValueType>
  /** Логгер для записи операций кэша. Опционально. */
  logger: Logger
}>

/**
 * Функция для генерации ключа кэша из опций запроса.
 *
 * @template KeyType - Тип ключа для кэша
 * @param options - Опции запроса для генерации ключа
 * @returns Строковый ключ для использования в хранилище
 */
export type GetStorageCacheKey<KeyType = unknown> = (options: DeepReadonly<KeyType>) => string

/**
 * Кэш для хранилища с поддержкой валидации и автоматического управления TTL.
 *
 * Предоставляет типизированный интерфейс для работы с кэшем, автоматически сериализует
 * и десериализует данные в JSON, валидирует их с помощью Zod-схемы и управляет временем жизни записей.
 *
 * @template KeyType - Тип ключа для кэша (например, опции запроса)
 * @template ValueType - Тип значения, хранимого в кэше
 *
 * @example
 * ```typescript
 * import { StorageCache } from "@moontalk/storages"
 * import { z } from "zod"
 *
 * const cache = new StorageCache({
 *   getStorageKey: (options) => `user:${options.id}`,
 *   schema: z.object({ id: z.number(), name: z.string() }),
 *   ttl: 3600000, // 1 час
 * })
 *
 * await cache.trySet({ id: 1 }, { id: 1, name: "John" })
 * const user = await cache.tryGet({ id: 1 })
 * ```
 */
export class StorageCache<KeyType = unknown, ValueType = unknown> {
  // Constants

  /** Префикс для логов операций кэша. */
  static readonly loggerPrefix = "[StorageCache]"
  /** Время жизни кэша по умолчанию (1 час). */
  static readonly defaultTtl = 1 * 60 * 60 * 1_000

  // Fields

  private readonly _getStorageKey: GetStorageCacheKey<KeyType>
  private readonly _storage: Storage
  private readonly _ttl: number
  private readonly _schema: z.ZodSchema<ValueType>
  private readonly _logger: Logger | undefined

  // Constructor

  /**
   * Создаёт новый экземпляр StorageCache.
   *
   * @param options - Опции для создания кэша
   * @param options.getStorageKey - Функция для генерации ключа кэша. По умолчанию использует JSON.stringify
   * @param options.storage - Хранилище для кэша. По умолчанию создаётся новый InMemoryStorage
   * @param options.ttl - Время жизни кэша в миллисекундах. По умолчанию 1 час
   * @param options.schema - Схема для валидации значений. По умолчанию z.unknown()
   * @param options.logger - Логгер для записи операций кэша. Опционально
   */
  constructor({
    getStorageKey = options => JSON.stringify(options),
    storage = new InMemoryStorage(),
    ttl = StorageCache.defaultTtl,
    schema = z.unknown() as z.ZodSchema<ValueType>,
    logger,
  }: Readonly<StorageCacheOptions<KeyType, ValueType>>) {
    this._getStorageKey = getStorageKey
    this._storage = storage
    this._ttl = ttl
    this._schema = schema
    this._logger = logger
  }

  // Methods

  /**
   * Пытается получить значение из кэша.
   *
   * Генерирует ключ кэша из переданного ключа, получает значение из хранилища,
   * десериализует JSON и валидирует данные с помощью схемы. При ошибках чтения,
   * парсинга или валидации логирует предупреждение и возвращает undefined.
   *
   * @param key - Ключ для получения значения из кэша
   * @returns Promise, который разрешается в значение из кэша или undefined, если значение не найдено или произошла ошибка
   */
  async tryGet(key: DeepReadonly<KeyType>): Promise<ValueType | undefined> {
    this._logger?.debug(`${StorageCache.loggerPrefix} Trying to get value for key:`, key)

    try {
      const storageKey = this._getStorageKey(key)
      const value = await this._storage.get(storageKey)

      if (value == null) return undefined

      const json = JSON.parse(value)
      const data = this._schema.parse(json)

      this._logger?.debug(`${StorageCache.loggerPrefix} Got value:`, data)

      return data
    } catch (error) {
      this._logger?.warn(`${StorageCache.loggerPrefix} Failed to get value: ${error}`)
      return undefined
    }
  }

  /**
   * Пытается сохранить значение в кэш.
   *
   * Генерирует ключ кэша из переданного ключа, сериализует значение в JSON
   * и сохраняет его в хранилище с указанным TTL. При ошибках сохранения
   * логирует предупреждение и возвращает false.
   *
   * @param key - Ключ для сохранения значения в кэш
   * @param value - Значение для сохранения в кэш
   * @returns Promise, который разрешается в true, если значение успешно сохранено, иначе false
   */
  async trySet(key: DeepReadonly<KeyType>, value: ValueType): Promise<boolean> {
    this._logger?.debug(`${StorageCache.loggerPrefix} Trying to set value for key:`, key)

    try {
      const storageKey = this._getStorageKey(key)
      const json = JSON.stringify(value)

      await this._storage.set(storageKey, json, this._ttl)

      this._logger?.debug(`${StorageCache.loggerPrefix} Set value:`, value)
      return true
    } catch (error) {
      this._logger?.warn(`${StorageCache.loggerPrefix} Failed to set value: ${error}`)
      return false
    }
  }

  /**
   * Пытается удалить значение из кэша.
   *
   * Генерирует ключ кэша из переданного ключа и удаляет соответствующую запись
   * из хранилища. При ошибках удаления логирует предупреждение и возвращает false.
   *
   * @param key - Ключ для удаления значения из кэша
   * @returns Promise, который разрешается в true, если значение успешно удалено, иначе false
   */
  async delete(key: DeepReadonly<KeyType>): Promise<boolean> {
    this._logger?.debug(`${StorageCache.loggerPrefix} Trying to delete value for key:`, key)

    try {
      const storageKey = this._getStorageKey(key)
      await this._storage.delete(storageKey)
      return true
    } catch (error) {
      this._logger?.warn(`${StorageCache.loggerPrefix} Failed to delete value: ${error}`)
      return false
    }
  }

  /**
   * Пытается очистить весь кэш.
   *
   * Удаляет все записи из хранилища кэша. При ошибках очистки логирует
   * предупреждение и возвращает false.
   *
   * @returns Promise, который разрешается в true, если кэш успешно очищен, иначе false
   */
  async clear(): Promise<boolean> {
    this._logger?.debug(`${StorageCache.loggerPrefix} Trying to clear cache`)

    try {
      await this._storage.clear()
      this._logger?.debug(`${StorageCache.loggerPrefix} Cleared cache`)
      return true
    } catch (error) {
      this._logger?.warn(`${StorageCache.loggerPrefix} Failed to clear cache: ${error}`)
      return false
    }
  }
}
