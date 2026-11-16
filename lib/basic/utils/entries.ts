import { z } from "zod"
import type { Simplify } from "@cutticat/types"

/**
 * Zod schema of one stored entry.
 *
 * `value` is the payload. `expiresAt` is an expiry instant in milliseconds. Omit `expiresAt` to
 * keep the value. A missing `value`, or an `expiresAt` that is not a number, fails the schema.
 */
export const BasicStorageEntrySchema: z.ZodObject<
  { value: z.ZodUnknown; expiresAt: z.ZodOptional<z.ZodNumber> },
  z.core.$strip
> = z.object({
  value: z.unknown(),
  expiresAt: z.number().optional(),
})

/**
 * Record stored by backends that keep expiry next to the value.
 *
 * Built from {@link BasicStorageEntrySchema}. `value` is narrowed to `ValueType`.
 */
export type BasicStorageEntry<ValueType = unknown> = Simplify<
  Omit<z.infer<typeof BasicStorageEntrySchema>, "value"> & {
    /** Payload stored under the key. */
    value: ValueType
  }
>
