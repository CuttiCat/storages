/** Returns an in-memory {@link Storage} for WebJsonStorage tests. */
export function createFakeWebStore(): Storage {
  const data = new Map<string, string>()

  return {
    /** Number of stored keys. */
    get length(): number {
      return data.size
    },

    /**
     * Returns the key at an index.
     *
     * @param index - Zero-based index.
     * @returns The key, or `null` when the index is out of range.
     */
    key(index: number): string | null {
      return [...data.keys()][index] ?? null
    },

    /**
     * Reads a stored string.
     *
     * @param key - Storage key.
     * @returns The stored string, or `null` when the key is missing.
     */
    getItem(key: string): string | null {
      return data.get(key) ?? null
    },

    /**
     * Stores a string.
     *
     * @param key - Storage key.
     * @param value - String value.
     */
    setItem(key: string, value: string): void {
      data.set(key, value)
    },

    /**
     * Deletes one key.
     *
     * @param key - Storage key.
     */
    removeItem(key: string): void {
      data.delete(key)
    },

    /** Deletes every key. */
    clear(): void {
      data.clear()
    },
  }
}
