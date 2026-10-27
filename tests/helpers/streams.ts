/**
 * Builds a stream that emits `chunks` and closes.
 *
 * @param chunks - Chunks, in order.
 * @returns Web byte stream.
 */
export function streamOf(...chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })
}
