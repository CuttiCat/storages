import { BasicNullStorage } from "@/basic/neutral/BasicNullStorage.js"
import type { BlobStorage, BlobStorageMeta, BlobStorageSetOptions } from "../BlobStorage.js"

/**
 * Blob storage that keeps nothing.
 *
 * `get` and `head` are always `undefined`. Useful in tests.
 */
export class BlobNullStorage
  extends BasicNullStorage<
    ReadableStream<Uint8Array>,
    ReadableStream<Uint8Array>,
    BlobStorageSetOptions
  >
  implements BlobStorage
{
  /**
   * Always returns `undefined`.
   *
   * @param _key - Storage key. Ignored.
   * @returns `undefined`.
   */
  async head(_key: string): Promise<BlobStorageMeta | undefined> {
    return undefined
  }
}
