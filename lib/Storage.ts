/**
 * Интерфейс key-value хранилища с поддержкой TTL.
 *
 * @template T - Тип хранимых значений (по умолчанию unknown)
 */
export type Storage<T = unknown> = {
  /**
   * Сохраняет значение по ключу с опциональным временем жизни.
   *
   * @param key - Ключ для сохранения
   * @param value - Значение для сохранения
   * @param ttl - Время жизни в миллисекундах. Если не указано, значение хранится бессрочно
   */
  set(key: string, value: T, ttl?: number): Promise<void>

  /**
   * Получает значение по ключу.
   *
   * @param key - Ключ для получения значения
   * @returns Значение или undefined, если ключ не найден или истёк TTL
   */
  get(key: string): Promise<T | undefined>

  /**
   * Удаляет значение по ключу.
   *
   * @param key - Ключ для удаления
   */
  delete(key: string): Promise<void>

  /**
   * Очищает всё хранилище.
   */
  clear(): Promise<void>
}
