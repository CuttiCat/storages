# @cutticat/storages Scripts

> Documentation for [`package.json`](../package.json) scripts in the storages library

## Contents

- [Overview](#overview)
- [Requirements](#requirements)
- [Build](#build)
- [Packing](#packing)
- [Testing](#testing)
- [Linting and formatting](#linting-and-formatting)

## Overview

Scripts for developing, building, and checking code quality in the storages library.

## Requirements

- **Node.js**: >= 24.14.0
- **pnpm**: >= 12.21.0

## Build

### `build`

```bash
pnpm run build
```

**Description**: Type-checks TypeScript and builds the library via tsdown
**Command**: `tsc -p ./tsconfig.build.json && tsdown`
**Output**: Files in `dist/neutral/`, `dist/node/` and `dist/browser/` (index.js, index.d.ts,
source maps). tsdown clears the output before each build, so there is no separate `clean` script.
**Types**: `tsconfig.build.json` enables `isolatedDeclarations`, so every export needs an explicit
type and tsdown emits `.d.ts` with oxc.

## Packing

`prepack` / `postpack` run automatically on `pnpm pack` and `pnpm publish`.
Relative README links (`documents/…`) become GitFlic blob URLs for npm; git
keeps the relative ones.

Commit README edits before packing: `postpack` restores the file from git and drops uncommitted
changes. `pnpm pack --dry-run` runs `prepack` but not `postpack` and leaves the rewritten links
in the working tree.

### `prepack`

```bash
pnpm run prepack
```

**Description**: Rewrites relative destinations in `README.md` via
[`@cutticat/md-url-map`](https://www.npmjs.com/package/@cutticat/md-url-map)
**Command**: `md-url-map pack`

### `postpack`

```bash
pnpm run postpack
```

**Description**: Restores `README.md` in the working tree after packing
**Command**: `git checkout -- README.md`

## Testing

Tests run on Node.js native type stripping, without a loader. They import the code under test
through the `#/*` subpath import (`#/json/JsonStorage.ts`) and shared test code through
`#tests/*`; `package.json` maps them to `./lib/*` and `./tests/*`.

### `test`

```bash
pnpm run test
```

**Description**: Runs tests. Postgres and Redis tests start containers through
Testcontainers and need a reachable Docker daemon. Without one, those tests
are skipped. The other backends do not need Docker.
**Command**: `node --test "./tests/**/*.test.ts"`
**Dependencies**: pnpm denies the install scripts of `ssh2`, `cpu-features` and `protobufjs`,
which Testcontainers pulls in through `dockerode` (`permissions` in `pnpm-workspace.yaml`). They
only build optional native add-ons, and the tests do not need them.

### `test:watch`

```bash
pnpm run test:watch
```

**Description**: Runs tests in watch mode (re-runs on file changes)
**Command**: `node --test --watch "./tests/**/*.test.ts"`

### `test:coverage`

```bash
pnpm run test:coverage
```

**Description**: Runs tests with coverage report
**Command**: `node --test --experimental-test-coverage "./tests/**/*.test.ts"`

## Linting and formatting

Uses [Biome](https://biomejs.dev/) for style checks and formatting. Biome's Markdown formatter is
off: markdownlint (`.markdownlint.json`) owns Markdown.

### `lint`

```bash
pnpm run lint
```

**Description**: Checks code against rules and reports issues
**Command**: `biome check .`

### `lint:fix`

```bash
pnpm run lint:fix
```

**Description**: Automatically fixes safe issues
**Command**: `biome check --write .`

### `lint:fix:unsafe`

```bash
pnpm run lint:fix:unsafe
```

**Description**: Aggressive auto-fix (including potentially unsafe changes)
**Command**: `biome check --write --unsafe .`
**Warning**: May introduce unwanted changes

### `format`

```bash
pnpm run format
```

**Description**: Formats files according to project settings
**Command**: `biome format --write .`

### `format:check`

```bash
pnpm run format:check
```

**Description**: Checks formatting without making changes
**Command**: `biome format .`
**Usage**: In CI/CD for verification without auto-fix
