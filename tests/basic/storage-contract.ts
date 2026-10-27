import assert from "node:assert"
import { setTimeout as sleep } from "node:timers/promises"
import type { DeepReadonly, FullyUndefinable, MaybePromise } from "@cutticat/types"
import type { BasicStorage } from "@/basic/BasicStorage.js"
import { mustGet } from "@tests/helpers/assertions.js"
import { byText } from "@tests/helpers/comparison.js"
import { collectEntries, collectKeys, collectValues } from "@tests/helpers/iteration.js"

/**
 * Values and conversions for {@link assertBasicStorageContract}.
 *
 * `ValueType` is what the assertions compare. It matches the storage types when `toInput` and
 * `fromOutput` are omitted. At least two entries. Do not use the keys `ttl-short`, `ttl-kept`,
 * `ttl-forever`, or `ttl-brief`.
 */
export type BasicStorageContractSamples<InputType, OutputType, ValueType = InputType> = {
  /** Values stored under their keys, in insertion order. At least two. */
  entries: { key: string; value: ValueType }[]
  /** Replaces the first entry. */
  replaced: ValueType
} & FullyUndefinable<{
  /** Turns a sample into the value `set` accepts. Omit it when that value is the sample. */
  toInput: (value: ValueType) => InputType
  /** Turns a `get` result into a sample. Omit it when `get` already returns the sample. */
  fromOutput: (value: OutputType) => MaybePromise<ValueType>
  /** Called after a missing key was checked through `get`. */
  onMissing: (key: string) => Promise<void>
  /** Called after a stored value was read back. */
  onStored: (key: string, value: ValueType) => Promise<void>
}>

/** Two strings for a storage whose `get` and `set` use `string`. */
export const stringSamples = {
  entries: [
    { key: "first", value: "one" },
    { key: "second", value: "two" },
  ],
  replaced: "replaced",
} satisfies BasicStorageContractSamples<string, string>

/**
 * Asserts the behavior every storing {@link BasicStorage} must share.
 *
 * Covers a missing key, writes, overwrite, delete, clear, TTL, and iteration. A null storage keeps
 * nothing, so it does not belong here. A missing or expired key is `undefined`. Overwrite and
 * delete of one key leave the others in place. An expired key may still appear in `keys`.
 *
 * @param storage - Backend under test. One instance per run.
 * @param samples - Values to write and the way to compare them.
 * @param label - Shown in assertion messages.
 * @returns Promise that resolves when every contract assertion has passed.
 */
export async function assertBasicStorageContract<InputType, OutputType, ValueType = InputType>(
  storage: BasicStorage<InputType, OutputType>,
  samples: DeepReadonly<BasicStorageContractSamples<InputType, OutputType, ValueType>>,
  label: string
): Promise<void> {
  const ttl = 200
  const pastTtl = 350
  const first = samples.entries[0]
  const rest = samples.entries.slice(1)

  if (first == null || rest.length === 0) {
    throw new Error("assertBasicStorageContract needs at least two entries")
  }

  const toInput = samples.toInput ?? (value => value as unknown as InputType)
  const fromOutput = samples.fromOutput ?? (value => value as unknown as MaybePromise<ValueType>)
  const inputOf = (value: DeepReadonly<ValueType>) => toInput(value as ValueType)

  // Missing

  await assertMissingKey("missing", `${label}: get of a missing key`)
  await storage.delete("missing")
  await assertMissingKey("missing", `${label}: delete of a missing key`)

  // Write

  for (const entry of samples.entries) {
    await storage.set(entry.key, inputOf(entry.value))
  }

  for (const entry of samples.entries) {
    assert.deepStrictEqual(await read(entry.key), entry.value, `${label}: reads back ${entry.key}`)
  }

  const keys = (await collectKeys(storage)).toSorted(byText)
  assert.deepStrictEqual(
    keys,
    samples.entries.map(entry => entry.key).toSorted(byText),
    `${label}: keys lists stored keys`
  )

  const entries = await Promise.all(
    (await collectEntries(storage)).map(async ([key, value]) => {
      return [key, await fromOutput(value)] as const
    })
  )
  entries.sort(([left], [right]) => byText(left, right))
  assert.deepStrictEqual(
    entries,
    samples.entries
      .toSorted((left, right) => byText(left.key, right.key))
      .map(entry => {
        return [entry.key, entry.value] as const
      }),
    `${label}: entries lists stored pairs`
  )

  const values = (await Promise.all((await collectValues(storage)).map(fromOutput)))
    .map(item => JSON.stringify(item))
    .sort()
  assert.deepStrictEqual(
    values,
    samples.entries.map(entry => JSON.stringify(entry.value)).sort(),
    `${label}: values lists stored values`
  )

  // Overwrite

  await storage.set(first.key, inputOf(samples.replaced))
  assert.deepStrictEqual(await read(first.key), samples.replaced, `${label}: set overwrites`)
  for (const entry of rest) {
    assert.deepStrictEqual(await read(entry.key), entry.value, `${label}: set leaves ${entry.key}`)
  }

  // Delete

  await storage.delete(first.key)
  await assertMissingKey(first.key, `${label}: delete removes`)
  for (const entry of rest) {
    assert.deepStrictEqual(
      await read(entry.key),
      entry.value,
      `${label}: delete leaves ${entry.key}`
    )
  }
  await storage.delete(first.key)
  await assertMissingKey(first.key, `${label}: delete is idempotent`)

  for (const entry of samples.entries) await storage.delete(entry.key)

  // Clear

  await storage.set("left", inputOf(first.value))
  await storage.set("right", inputOf(first.value))
  await storage.clear()
  await assertMissingKey("left", `${label}: clear removes`)
  await assertMissingKey("right", `${label}: clear removes every key`)

  // TTL

  await storage.set("ttl-short", inputOf(first.value), { ttl })
  assert.deepStrictEqual(
    await read("ttl-short"),
    first.value,
    `${label}: keeps a value inside its TTL`
  )

  await sleep(50)
  assert.deepStrictEqual(
    await read("ttl-short"),
    first.value,
    `${label}: keeps a value 50 ms into its TTL`
  )
  await storage.set("ttl-short", inputOf(samples.replaced))
  await storage.set("ttl-kept", inputOf(first.value))
  await storage.set("ttl-forever", inputOf(first.value), { ttl: Number.POSITIVE_INFINITY })
  await storage.set("ttl-brief", inputOf(first.value), { ttl })
  assert.deepStrictEqual(await read("ttl-brief"), first.value, `${label}: keeps a fresh TTL`)

  await sleep(pastTtl)

  const keptKeys = await collectKeys(storage)
  const expectedKept = ["ttl-forever", "ttl-kept", "ttl-short"]

  for (const key of expectedKept) {
    assert.ok(keptKeys.includes(key), `${label}: keys keeps ${key}`)
  }
  for (const key of keptKeys) {
    assert.ok(key === "ttl-brief" || expectedKept.includes(key), `${label}: keys lists ${key}`)
  }

  assert.deepStrictEqual(
    await read("ttl-short"),
    samples.replaced,
    `${label}: a new set replaces the TTL`
  )
  assert.deepStrictEqual(
    await read("ttl-kept"),
    first.value,
    `${label}: keeps a value that has no TTL`
  )
  assert.deepStrictEqual(
    await read("ttl-forever"),
    first.value,
    `${label}: keeps a value when the TTL is Infinity`
  )
  await assertMissingKey("ttl-brief", `${label}: drops a value after its TTL`)

  await storage.clear()
  await assertMissingKey("ttl-short", `${label}: clear after TTL`)

  async function read(key: string): Promise<ValueType> {
    const value = await fromOutput(await mustGet(storage, key, `${label}: ${key} is stored`))
    await samples.onStored?.(key, value)
    return value
  }

  async function assertMissingKey(key: string, message: string): Promise<void> {
    assert.strictEqual(await storage.get(key), undefined, message)
    await samples.onMissing?.(key)
  }
}
