/**
 * In-memory {@link Storage} for browser storage tests.
 */
export class FakeWebStorage implements Storage {
  // Fields

  private readonly _data = new Map<string, string>()

  // Methods

  /** Number of stored keys. */
  get length(): number {
    return this._data.size
  }

  /**
   * Returns the key at an index.
   *
   * @param index - Zero-based index.
   * @returns The key, or `null` when the index is out of range.
   */
  key(index: number): string | null {
    return [...this._data.keys()][index] ?? null
  }

  /**
   * Reads a stored string.
   *
   * @param key - Storage key.
   * @returns The stored string, or `null` when the key is missing.
   */
  getItem(key: string): string | null {
    return this._data.get(key) ?? null
  }

  /**
   * Stores a string.
   *
   * @param key - Storage key.
   * @param value - String value.
   */
  setItem(key: string, value: string): void {
    this._data.set(key, value)
  }

  /**
   * Deletes one key.
   *
   * @param key - Storage key.
   */
  removeItem(key: string): void {
    this._data.delete(key)
  }

  /** Deletes every key. */
  clear(): void {
    this._data.clear()
  }
}
