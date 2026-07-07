# @cutticat/storages Structure

> File and directory organization of the CuttiCat storages library

## Contents

- [Overview](#overview)
- [Root directory](#root-directory)
- [Configuration](#configuration)

## Overview

`@cutticat/storages` is a library for detecting contact type (email/phone), normalization, and formatting. Built as an ESM module via tsdown. Source in `lib/`, tests in `tests/`, artifacts in `dist/`.

## Root directory

```txt
storages/
├── lib/                     # Library source code
├── tests/                   # Tests
├── documents/               # Documentation (SCRIPTS.md, STYLE_GUIDE.md, STRUCTURE.md)
├── dist/                    # Build artifacts (generated)
├── package.json
├── tsconfig.json            # TypeScript configuration
├── tsconfig.build.json      # Build configuration
├── tsdown.config.ts         # tsdown configuration
├── biome.json               # Biome linter and formatter
├── gitflic-ci.yaml
├── .editorconfig
├── .gitignore
├── .cursorignore
├── .gitattributes
├── LICENSE.txt
└── README.md
```

## Configuration

- **tsconfig.json** — TypeScript configuration (includes `lib/` and `tests/`)
- **tsconfig.build.json** — extends tsconfig, `lib/` only for builds
- **tsdown.config.ts** — builds from `lib/index.ts` to `dist/`, ESM + d.ts
- **biome.json** — formatting and linting
