import type { RedisClientType } from "redis"

/**
 * In-memory fake Redis client for testing RedisJsonStorage without a real Redis server.
 * Implements the subset of Redis API used by RedisJsonStorage: set, setEx, get, del, keys.
 */
export class FakeRedisClient {
  private readonly _data = new Map<string, string>()
  private readonly _timers = new Map<string, ReturnType<typeof setTimeout>>()

  async set(key: string, value: string): Promise<string> {
    this._clearTimer(key)
    this._data.set(key, value)
    return "OK"
  }

  async setEx(key: string, ttlSeconds: number, value: string): Promise<string> {
    this._data.set(key, value)

    if (ttlSeconds > 0 && Number.isFinite(ttlSeconds)) {
      const timer = setTimeout(() => {
        this._data.delete(key)
        this._timers.delete(key)
      }, ttlSeconds * 1_000)
      this._clearTimer(key)
      this._timers.set(key, timer)
    }

    return "OK"
  }

  async get(key: string): Promise<string | null> {
    const value = this._data.get(key)
    return value ?? null
  }

  async del(...args: (string | string[])[]): Promise<number> {
    const keys = args.flatMap(k => (Array.isArray(k) ? k : [k]))
    let deleted = 0
    for (const key of keys) {
      if (this._data.has(key)) {
        this._clearTimer(key)
        this._data.delete(key)
        deleted++
      }
    }
    return deleted
  }

  async keys(pattern: string): Promise<string[]> {
    if (pattern.endsWith("*")) {
      const prefix = pattern.slice(0, -1)
      return [...this._data.keys()].filter(k => k.startsWith(prefix))
    }
    return this._data.has(pattern) ? [pattern] : []
  }

  async quit(): Promise<void> {
    for (const timer of this._timers.values()) clearTimeout(timer)
    this._timers.clear()
    this._data.clear()
  }

  private _clearTimer(key: string): void {
    const timer = this._timers.get(key)
    if (timer != null) {
      clearTimeout(timer)
      this._timers.delete(key)
    }
  }
}

/** Returns FakeRedisClient cast to RedisClientType for use with RedisJsonStorage. */
export function createFakeRedisClient(): RedisClientType {
  return new FakeRedisClient() as unknown as RedisClientType
}
