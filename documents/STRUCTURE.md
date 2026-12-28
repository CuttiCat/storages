# @cutticat/storages Structure

> File and directory organization of the CuttiCat storages library

## Contents

- [Overview](#overview)
- [Root directory](#root-directory)
- [Configuration](#configuration)

## Overview

`@cutticat/storages` is a key-value library with TTL, for JSON values and byte streams. Built as
an ESM module via tsdown. Source in `lib/`, tests in `tests/`, artifacts in `dist/`.

`lib/basic/` is the key-value core. `lib/json/` and `lib/blob/` are the facades on top of it. The
package root exports the neutral JSON and blob storages. `./node` adds the Node ones. `./browser`
adds `JsonWebStorage` and `BlobWebStorage`. `basic` is not a package entry. Byte-record helpers
stay off the blob barrel.

Each of `basic`, `blob`, and `json` is split the same way. `neutral/` runs everywhere.
`browser/` is the browser backend. `node/` is the Node backends, and `node/sql/` is Postgres
and SQLite. `index.ts` re-exports `neutral` and the storage contract, which sits next to it.
`index.browser.ts` adds `browser`. `index.node.ts` adds `node`. Helpers used by more than one
group stay in a top-level `utils/`.
Helpers used by one group sit in that group. SQL column types and statement fragments live in
`node/sql/utils/`.

## Root directory

- `storages/`
  - `lib/` — library source
    - `index.ts` — `@cutticat/storages` (re-exports `blob/` and `json/`)
    - `index.node.ts` — `@cutticat/storages/node` (re-exports `blob/index.node` and
      `json/index.node`)
    - `index.browser.ts` — `@cutticat/storages/browser` (re-exports `blob/index.browser` and
      `json/index.browser`)
    - `basic/` — key-value core, not exported by the package
      - `index.ts` — re-exports `neutral`, `utils`, and `BasicStorage`
      - `index.node.ts` — the neutral barrel plus `node`
      - `index.browser.ts` — the neutral barrel plus `browser`
      - `BasicStorage.ts` — key-value contract
      - `neutral/` — `BasicInMemoryStorage`, `BasicNullStorage`, `BasicProxyStorage`
      - `browser/` — `BasicWebStorage`
      - `node/` — `BasicFileStorage`, `BasicRedisStorage`, and `sql/`
        - `sql/` — `BasicSqlStorage`, `BasicPgStorage`, `BasicSqliteStorage`
          - `utils/` — statement fragments and column types
            - `index.ts` — re-exports `clause` and `typed`
            - `clause.ts` — `SqlClause`
            - `typed.ts` — `sqlType` and `SqlFragment`
      - `utils/` — shared by every group, re-exported from `index.ts`
        - `index.ts` — re-exports `entries`, `iteration`, and `ttl`
        - `entries.ts` — `BasicStorageEntry`, `BasicStorageEntrySchema`
        - `iteration.ts` — `valuesFromKeys`, `entriesFromKeys`
        - `ttl.ts` — `isUsableTtl`, `expiresAtFromTtl`
    - `blob/` — blob contract and backends, exported from the package entries above
      - `index.ts` — re-exports `neutral` and `BlobStorage`
      - `index.node.ts` — the neutral barrel plus `node`
      - `index.browser.ts` — the neutral barrel plus `browser`
      - `BlobStorage.ts` — blob contract
      - `neutral/` — `BlobInMemoryStorage`, `BlobNullStorage`
      - `browser/` — `BlobWebStorage`
      - `node/` — `BlobFileStorage`, `BlobRedisStorage`, and `sql/`
        - `sql/` — `BlobPgStorage`, `BlobSqliteStorage`
      - `utils/` — byte layout shared by the file, Redis, and browser backends, not on the
        blob barrel
        - `index.ts` — re-exports `records`
        - `records.ts` — `readBlobRecord`, `writeBlobRecord`, `recordBodySize`, `BlobRecord`
    - `internal/` — helpers that are not a package entry
      - `streams.ts` — `readStreamBytes`, `bytesToStream`
    - `json/` — public JSON storages
      - `index.ts` — re-exports `neutral` and `JsonStorage`
      - `index.node.ts` — the neutral barrel plus `node`
      - `index.browser.ts` — the neutral barrel plus `browser`
      - `JsonStorage.ts` — JSON contract
      - `neutral/` — `JsonInMemoryStorage`, `JsonNullStorage`, `JsonSchemaStorage`
      - `browser/` — `JsonWebStorage`
      - `node/` — `JsonFileStorage`, `JsonRedisStorage`, and `sql/`
        - `sql/` — `JsonPgStorage`, `JsonSqliteStorage`
  - `tests/` — tests, mirroring `lib/`. `#tests/*` maps to this folder
    - `basic/` — `storage-contract.ts` for every key-value storage, then `neutral/`, `browser/`,
      and `node/`
    - `blob/` — `storage-contract.ts` for blobs, then the same split, plus `utils/` for the
      byte-record format and `node/sql/` for Postgres and SQLite
    - `json/` — `storage-contract.ts` for JSON, then the same split, plus `node/sql/` for
      Postgres and SQLite
    - `fakes/` — `FakeWebStorage.ts`
    - `helpers/` — shared test helpers
      - `assertions.ts` — `mustGet`
      - `comparison.ts` — `byText`
      - `docker.ts` — skip when no container runtime is reachable
      - `iteration.ts` — `collectKeys`, `collectValues`, `collectEntries`
      - `streams.ts` — `streamOf`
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
  - `.husky/` — git hooks (`pre-commit`, `pre-push`), installed by `pnpm install`
  - `.vscode/`
    - `settings.json` — shared editor settings
    - `extensions.json` — recommended VS Code extensions
  - `.gitignore`
  - `.gitattributes`
  - `LICENSE.txt`
  - `README.md`

## Configuration

- **package.json** `imports` — subpath imports `#/*` → `./lib/*` and `#tests/*` → `./tests/*`;
  tests import the code under test and shared test code through them
- **tsconfig.json** — TypeScript 7 for `lib/` and `tests/`; `.ts` import extensions and erasable
  syntax only, so Node.js runs the sources as is; `lib` matches the `engines.node` floor, plus
  `dom` for the browser `Storage` type
- **tsconfig.build.json** — extends tsconfig, `lib/` only for builds, with `isolatedDeclarations`
- **tsdown.config.ts** — three ESM targets: `lib/index.ts` → `dist/neutral/`
  (`platform: "neutral"`), `lib/index.node.ts` → `dist/node/` (`platform: "node"`),
  `lib/index.browser.ts` → `dist/browser/` (`platform: "neutral"`)
- **biome.json** — lint, format and import order (Markdown formatter off); the rules it
  enforces are listed in [STYLE_GUIDE.md](STYLE_GUIDE.md#checked-by-tools)
- **pnpm-workspace.yaml** — pnpm dependency permissions: tsdown agent skills and the
  Testcontainers native build scripts are denied; `@cutticat/*` skips the one-day
  `minimumReleaseAge` delay, since our own CI publishes it
- **.markdownlint.json** — Markdown line length **100** (MD013); see
  [STYLE_GUIDE.md](STYLE_GUIDE.md#markdown)
- **.vscode/settings.json** — shared VS Code settings
- **.vscode/extensions.json** — Biome, markdownlint and TypeScript 7 recommendations
