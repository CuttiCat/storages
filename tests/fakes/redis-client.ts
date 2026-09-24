import type { RedisClientType } from "redis"

/** Returns an in-memory Redis client for RedisJsonStorage tests. */
export function createFakeRedisClient(): RedisClientType {
  const data = new Map<string, string>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  const clearTimer = (key: string): void => {
    const timer = timers.get(key)

    if (timer != null) {
      clearTimeout(timer)
      timers.delete(key)
    }
  }

  return {
    /**
     * Stores a string value.
     * `expiration` type `PX` is a TTL in milliseconds, matching `SET`.
     *
     * @param key - Redis key.
     * @param value - String value.
     * @param options - Optional expiry. Only `expiration` type `PX` is honored.
     */
    async set(
      key: string,
      value: string,
      options?: { expiration?: { type: string; value?: number } | string }
    ): Promise<string> {
      clearTimer(key)
      data.set(key, value)

      const expiration = options?.expiration
      const px =
        expiration != null && typeof expiration === "object" && expiration.type === "PX"
          ? expiration.value
          : undefined

      if (px != null && px > 0 && Number.isFinite(px)) {
        const timer = setTimeout(() => {
          data.delete(key)
          timers.delete(key)
        }, px)
        timers.set(key, timer)
      }

      return "OK"
    },

    /**
     * Stores a string value that expires after a number of seconds.
     *
     * @param key - Redis key.
     * @param seconds - Time to live in seconds.
     * @param value - String value.
     */
    async setEx(key: string, seconds: number, value: string): Promise<string> {
      data.set(key, value)

      if (seconds > 0 && Number.isFinite(seconds)) {
        const timer = setTimeout(() => {
          data.delete(key)
          timers.delete(key)
        }, seconds * 1_000)
        clearTimer(key)
        timers.set(key, timer)
      }

      return "OK"
    },

    /**
     * Reads a string value.
     *
     * @param key - Redis key.
     * @returns The stored string, or `null` when the key is missing.
     */
    async get(key: string): Promise<string | null> {
      return data.get(key) ?? null
    },

    /**
     * Deletes one key or several keys.
     *
     * @param keys - One key, a list of keys, or a mix of both.
     * @returns How many keys were removed.
     */
    async del(...keys: (string | string[])[]): Promise<number> {
      const flatKeys = keys.flatMap(key => (Array.isArray(key) ? key : [key]))
      let deleted = 0

      for (const key of flatKeys)
        if (data.has(key)) {
          clearTimer(key)
          data.delete(key)
          deleted++
        }

      return deleted
    },

    /**
     * Lists keys matching a pattern.
     *
     * @param pattern - Glob pattern. Only a trailing `*` is treated as a prefix.
     * @returns Matching keys.
     */
    async keys(pattern: string): Promise<string[]> {
      if (pattern.endsWith("*")) {
        const prefix = pattern.slice(0, -1)
        return [...data.keys()].filter(key => key.startsWith(prefix))
      }

      return data.has(pattern) ? [pattern] : []
    },

    /** Clears stored keys and pending expiry timers. */
    async quit(): Promise<void> {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
      data.clear()
    },
  } as unknown as RedisClientType
}
