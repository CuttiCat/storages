import { defineConfig } from "tsdown"

const common = {
  format: "esm",
  dts: true,
  clean: true,
  tsconfig: "./tsconfig.build.json",
} as const

export default defineConfig([
  {
    ...common,

    entry: "./lib/index.ts",
    platform: "neutral",
    outDir: "./dist/neutral",
  },
  {
    ...common,

    entry: "./lib/index.node.ts",
    platform: "node",
    outDir: "./dist/node",
  },
])
