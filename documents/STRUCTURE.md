# @cutticat/storages Structure

> File and directory organization of the CuttiCat storages library

## Contents

- [Overview](#overview)
- [Root directory](#root-directory)
- [Configuration](#configuration)

## Overview

`@cutticat/storages` is a JSON key-value library with TTL. Built as an ESM module via tsdown.
Source in `lib/`, tests in `tests/`, artifacts in `dist/`.

JSON backends live under `lib/json/`. The package root exports the neutral ones. `./node` adds
the Node backends. Blob backends are not in this tree yet.

## Root directory

- `storages/`
  - `lib/` — library source
    - `index.ts` — `@cutticat/storages` (re-exports `json/`)
    - `index.node.ts` — `@cutticat/storages/node` (re-exports `json/index.node`)
    - `json/` — `JsonStorage` and its backends
      - `index.ts` — `JsonStorage`, `SchemaJsonStorage`, `InMemoryJsonStorage`,
        `NullJsonStorage`, `isUsableTtl`
      - `index.node.ts` — the neutral barrel plus `FileJsonStorage`, `PgJsonStorage`,
        `RedisJsonStorage`
      - `utils.ts` — `isUsableTtl`
  - `tests/` — tests, mirroring `lib/`
    - `json/` — one test file per JSON backend
    - `fakes/` — in-memory Redis and pg stand-ins
  - `documents/` — Documentation (SCRIPTS.md, STYLE_GUIDE.md, STRUCTURE.md)
  - `dist/` — Build artifacts (generated)
  - `package.json`
  - `tsconfig.json` — TypeScript configuration
  - `tsconfig.build.json` — Build configuration
  - `tsdown.config.ts` — tsdown configuration
  - `biome.json` — Biome linter and formatter
  - `.markdownlint.json`
  - `gitflic-ci.yaml`
  - `.editorconfig`
  - `.vscode/`
    - `settings.json` — shared editor settings
    - `extensions.json` — recommended VS Code / Cursor extensions
  - `.gitignore`
  - `.cursorignore`
  - `.gitattributes`
  - `LICENSE.txt`
  - `README.md`

## Configuration

- **tsconfig.json** — TypeScript configuration (includes `lib/` and `tests/`)
- **tsconfig.build.json** — extends tsconfig, `lib/` only for builds
- **tsdown.config.ts** — two ESM targets: `lib/index.ts` → `dist/neutral/` (`platform: "neutral"`),
  `lib/index.node.ts` → `dist/node/` (`platform: "node"`)
- **biome.json** — formatting and linting
- **.markdownlint.json** — Markdown line length **100** (MD013); see
  [STYLE_GUIDE.md](STYLE_GUIDE.md#markdown)
- **.vscode/settings.json** — shared VS Code / Cursor settings
- **.vscode/extensions.json** — Biome + markdownlint recommendations
