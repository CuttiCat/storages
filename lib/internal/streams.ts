/**
 * Reads a web byte stream to the end and releases its reader.
 *
 * The caller can cancel the stream afterwards. A reader that stays locked makes `cancel` throw,
 * and a file stream can keep its descriptor open.
 *
 * @param stream - Open byte stream.
 * @returns The bytes.
 */
export async function readStreamBytes(
  stream: ReadableStream<Uint8Array>
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const totalLength = chunks.reduce((total, chunk) => total + chunk.byteLength, 0)
  const bytes = new Uint8Array(totalLength)

  let offset = 0

  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  return bytes
}

/**
 * Converts bytes to a web byte stream.
 *
 * @param bytes - Bytes.
 * @returns Web byte stream.
 */
export function bytesToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}
