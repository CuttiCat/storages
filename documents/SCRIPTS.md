# @cutticat/storages Scripts

> Documentation for [`package.json`](../package.json) scripts in the storages library

## Contents

- [Overview](#overview)
- [Requirements](#requirements)
- [Build](#build)
- [Packing](#packing)
- [Testing](#testing)
- [Linting and formatting](#linting-and-formatting)
- [Git hooks](#git-hooks)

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

`prepack` keeps the original next to it as `.README.md.orig` and `postpack` moves it back, so
uncommitted README edits survive packing. `pnpm pack --dry-run` runs `prepack` but not `postpack`:
run `pnpm exec md-url-map restore` afterwards (the next `pack` refuses until you do).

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

**Description**: Puts the original `README.md` back from the backup `prepack` left
**Command**: `md-url-map restore`

## Testing

Tests run on Node.js native type stripping, without a loader. They import the code under test
through the `#/*` subpath import (`#/json/JsonStorage.ts`) and shared test code through
`#tests/*`; `package.json` maps them to `./lib/*` and `./tests/*`.

### `test`

```bash
pnpm run test
```

**Description**: Type-checks `lib/` and `tests/`, then runs the tests. Type stripping does not
check types, so compile-time tests (`export type …Cases`) only run through this `tsc` step.
Postgres and Redis tests start containers through Testcontainers and need a reachable Docker
daemon. Without one, those tests are skipped. The other backends do not need Docker.
**Command**: `tsc && node --test "./tests/**/*.test.ts"`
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

Uses [Biome](https://biomejs.dev/) for style checks, formatting and import order. The style rules it
enforces are listed in [STYLE_GUIDE.md](./STYLE_GUIDE.md#checked-by-tools). Biome's Markdown
formatter is off: markdownlint (`.markdownlint.json`) owns Markdown.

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

**Description**: Automatically fixes safe issues and sorts imports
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

## Git hooks

### `prepare`

```bash
pnpm run prepare
```

**Description**: Installs git hooks from `.husky/`; `pnpm install` runs it by itself. Without
`.git` (a CI artifact, a tarball) husky does nothing and exits with 0  
**Command**: `husky`

| Hook | Checks | Time |
| --- | --- | --- |
| `pre-commit` | `biome check --staged` on staged files | seconds |
| `pre-push` | `lint`, `test`, `build` on each pushed branch tip | seconds |

`pre-push` runs the same scripts as [`gitflic-ci.yaml`](../gitflic-ci.yaml) except publishing.
Change both together: a library that adapts its CI adapts the hook too. The hook prints the
Node.js it runs on: a Git GUI or a non-interactive shell may pick another one from `PATH`. What
the hooks check and how to skip them: see [CONTRIBUTING.md](./CONTRIBUTING.md#git-hooks).
