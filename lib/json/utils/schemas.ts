import { z } from "zod"

/**
 * Envelope stored by {@link FileJsonStorage} and {@link WebJsonStorage}.
 * The base schema checks `value`.
 */
export const JsonStorageEntrySchema = z.object({
  /** Stored value. */
  value: z.unknown(),
  /** Expiry time in milliseconds, when the value has a TTL. */
  expiresAt: z.number().optional(),
})

/** Value plus an optional expiry timestamp. */
export type JsonStorageEntry = z.infer<typeof JsonStorageEntrySchema>
