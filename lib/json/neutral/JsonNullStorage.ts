import type { DeepReadonly } from "@cutticat/types"
import { BasicNullStorage } from "#/basic/neutral/BasicNullStorage.ts"
import type { JsonStorage } from "../JsonStorage.ts"

/** Storage that keeps nothing. `get` is always `undefined`. Useful in tests. */
export class JsonNullStorage<ValueType = unknown>
  extends BasicNullStorage<DeepReadonly<ValueType>, ValueType>
  implements JsonStorage<ValueType> {}
