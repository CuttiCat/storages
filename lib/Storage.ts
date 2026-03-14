/**
 * Тип для хранения данных с поддержкой TTL (time to live).
 */
export type Storage = {
  /**
   * Сохраняет значение по ключу с опциональным временем жизни.
   * @param key - Ключ для сохранения.
   * @param value - Значение для сохранения.
   * @param ttl - Время жизни в миллисекундах. Если не указано, значение хранится бессрочно (Infinity).
   */
  set(key: string, value: string, ttl?: number): Promise<void>
  /**
   * Получает значение по ключу.
   * @param key - Ключ для получения значения.
   * @returns Значение или undefined, если ключ не найден или истёк TTL.
   */
  get(key: string): Promise<string | undefined>
  /**
   * Удаляет значение по ключу.
   * @param key - Ключ для удаления.
   */
  delete(key: string): Promise<void>
  /**
   * Очищает всё хранилище.
   */
  clear(): Promise<void>
}
