import { z } from "zod"

/**
 * Zod-схема для валидации типа хранилища.
 * Используется для конфигурации выбора реализации Storage.
 */
export const StorageTypeSchema = z.enum(["memory", "redis"])

/**
 * Тип хранилища: "memory" (InMemoryStorage) или "redis" (RedisStorage).
 */
export type StorageType = z.infer<typeof StorageTypeSchema>
