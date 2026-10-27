import assert from "node:assert"
import { spawnSync } from "node:child_process"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { JsonInMemoryStorage } from "@/json/neutral/JsonInMemoryStorage.js"
import { assertJsonStorageContract } from "@tests/json/storage-contract.js"

test("JsonInMemoryStorage satisfies the storage contract", async () => {
  await assertJsonStorageContract(new JsonInMemoryStorage(), "JsonInMemoryStorage")
})

test("JsonInMemoryStorage TTL does not keep the process alive", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url))
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      [
        'import { JsonInMemoryStorage } from "./lib/json/neutral/JsonInMemoryStorage.ts"',
        "const storage = new JsonInMemoryStorage()",
        'await storage.set("key", "value", { ttl: 60_000 })',
      ].join("\n"),
    ],
    { cwd: root, timeout: 15_000, encoding: "utf8" }
  )

  assert.strictEqual(result.status, 0, result.stderr)
})
