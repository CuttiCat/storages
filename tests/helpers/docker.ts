import { execFile } from "node:child_process"
import { promisify } from "node:util"

const timeout = 15_000
const run = promisify(execFile)

let cached: Promise<boolean> | undefined

/**
 * Tells whether a container runtime is reachable.
 *
 * @returns `true` when containers can be started.
 */
export async function dockerAvailable(): Promise<boolean> {
  cached ??= probe()
  return await cached
}

/**
 * Reason a test was skipped, ready to hand to the test runner.
 *
 * @returns The reason, or `false` when the test should run.
 */
export async function skipWithoutDocker(): Promise<false | string> {
  return (await dockerAvailable()) ? false : "no container runtime is reachable"
}

async function probe(): Promise<boolean> {
  try {
    await run("docker", ["info", "--format", "{{.ServerVersion}}"], { timeout })
    return true
  } catch {
    return false
  }
}
