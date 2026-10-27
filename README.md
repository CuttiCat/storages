# @cutticat/storages

Key-value storage library with TTL support.

## Contents

- [Overview](#overview)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Entry points](#entry-points)
- [API](#api)
- [Documentation](#documentation)
- [Requirements](#requirements)

## Overview

The published API is JSON storage. `JsonStorage<ValueType>` is `get`, `set`, `delete`, `clear`,
and iteration. `set` takes an options object. The option today is `ttl` in milliseconds. Omit it,
or pass `Infinity`, and the value stays.

Each JSON class is a facade over a key-value core. The facade adds the codec. Pass `schema` and a
Zod check runs on read. `keys` stays on the inner storage. `values` and `entries` read through
`get`, so the schema applies to them. `JsonNullStorage` stores nothing.

Blob storage keeps a byte stream, metadata, and `head`. It lives in `lib/blob/` and is not a
package export. File, Redis, and Postgres blob classes sit on the blob node barrel. The browser
blob class sits on the blob browser barrel. File, browser, and Redis share one byte record. Redis
stores a zero in the record's expiry field and uses `PX` for the TTL. Postgres blob keeps the body
in `bytea` and the metadata in columns.

- **JsonInMemoryStorage** — values in memory, no serialization
- **JsonWebStorage** — a browser `Storage` (`localStorage`, `sessionStorage`)
- **JsonFileStorage** — one JSON file per key (Node.js)
- **JsonSqliteStorage** — JSON text rows in SQLite (Node.js)
- **JsonRedisStorage** — JSON strings in Redis
- **JsonPgStorage** — JSONB rows in PostgreSQL

## Installation

```bash
pnpm i @cutticat/storages
```

Node.js storages need their peer dependencies:

```bash
pnpm i redis   # JsonRedisStorage, node-redis 6
pnpm i pg      # JsonPgStorage
```

## Quick start

```typescript
import { JsonInMemoryStorage } from "@cutticat/storages"

const storage = new JsonInMemoryStorage<string>()
await storage.set("key", "value", { ttl: 60_000 })
const value = await storage.get("key")
```

With Redis and a Zod schema:

```typescript
import { z } from "zod"
import { createClient } from "redis"
import { JsonRedisStorage } from "@cutticat/storages/node"

const client = createClient({ url: "redis://localhost:6379" })
await client.connect()

const schema = z.object({ id: z.number(), name: z.string() })
const storage = new JsonRedisStorage({
  client,
  prefix: "app:",
  schema,
})

await storage.set("user:1", { id: 1, name: "John" }, { ttl: 60_000 })
const user = await storage.get("user:1")
```

## Entry points

- **`@cutticat/storages`** — `JsonStorage`, `JsonSchemaStorage`, `JsonInMemoryStorage`,
  `JsonNullStorage`.
- **`@cutticat/storages/node`** — the neutral entry plus `JsonFileStorage`, `JsonSqliteStorage`,
  `JsonRedisStorage`, `JsonPgStorage`. `redis` and `pg` are peers. SQLite uses `node:sqlite`.
  Importing this entry loads the `redis` package.
- **`@cutticat/storages/browser`** — the neutral entry plus `JsonWebStorage`.

`basic` and `blob` are not entries.

## API

### `JsonStorage<ValueType>`

- `set(key, value, options?)` — stores a value. `options.ttl` is milliseconds
- `get(key)` — the value, or `undefined` when the key is missing. A missing file throws
- `delete(key)` — removes one key. A missing key is not an error
- `clear()` — removes every key this storage owns
- `keys()` — keys this storage owns. Order is undefined
- `values()`, `entries()` — stored records. A key is omitted when `get` returns `undefined`

An expired key is not in `values` or `entries`. `keys` depends on the backend. File and browser
drop the key while listing. Postgres hides it until a later call deletes the row. Memory drops it
when the timer fires. Redis can still list it until something reads the key.

### `JsonSchemaStorage<ValueType>`

Wraps a `JsonStorage`. `get` returns `undefined` when the inner storage has no value. With
`schema`, the value is parsed on `get`, `values`, and `entries`. A schema failure throws, and the
stored value stays. `keys` is not parsed.

**Options:**

- `storage` — inner `JsonStorage`
- `schema` — optional Zod schema, checked on read

### `JsonNullStorage<ValueType>`

Stores nothing. `get` is always `undefined`. For tests and stubs.

### `JsonInMemoryStorage<ValueType>`

Keeps values by reference. Any type, no JSON round-trip. Optional `schema`. TTL is a timer: `get`
does not read the deadline again. In Node.js the timer does not keep the process alive. The runtime
clamps a delay above 2^31−1 ms (about 24.8 days), so a longer TTL can expire immediately.

### `JsonFileStorage<ValueType>`

One JSON file per key (Node.js). The file body is `{ value, expiresAt }`.

**Options:**

- `rootDir` — directory for the files. Default is `.cutticat/storages/json-file` under the
  current working directory
- `schema` — optional Zod schema, checked on read
- `now` — clock in milliseconds (default `Date.now`)
- `keyToPath` — path relative to `rootDir`. Default is `JsonFileStorage.defaultKeyToPath`: a
  base64url name and a `.json` suffix
- `pathToKey` — relative path back to a key (default: `JsonFileStorage.defaultPathToKey`)

`clear` deletes `rootDir` and everything inside it. A missing file throws. Invalid JSON throws, and
the file stays. A body without `value`, or with a non-number `expiresAt`, throws, and the file
stays. A value that fails `schema` throws, and the file stays. An expired entry is deleted on read.

`keys` walks `rootDir`, including nested files, and drops an expired file the same way `get`
does, without checking `schema`. The default `keyToPath` is reversible, so a listed key is the
string passed to `set`. A custom `keyToPath` needs `pathToKey` for that. `values` and `entries`
call `get`. When `rootDir` cannot be read, `keys` yields nothing. The walk uses
`@cutticat/fs-extras`.

### `JsonRedisStorage<ValueType>`

JSON strings in Redis. `GET` is read as a buffer through `client.withTypeMapping`. The constructor
needs node-redis 6. A 4.x client throws there.

**Options:**

- `client` — connected Redis client
- `prefix` — prepended to every key (default `cutticat:storages:json-redis:`)
- `schema` — optional Zod schema, checked on read

TTL is milliseconds, sent as `SET` with `expiration` type `PX`. `clear` runs `KEYS` for the prefix
and deletes the matches. An explicit empty prefix matches every key. `KEYS` walks the keyspace.
`keys` lists the prefix and does not read values, so an expired key can still appear until Redis
drops it on access. A value that is not JSON throws, and the key stays. A value that fails
`schema` throws, and the key stays.

### `JsonWebStorage<ValueType>`

A browser `Storage` (`localStorage`, `sessionStorage`, or the same shape). Each value is
`{ value, expiresAt }`.

**Options:**

- `webStorage` — the `Storage` object (default `localStorage`)
- `prefix` — prepended to every key (default `cutticat:storages:json-web:`)
- `schema` — optional Zod schema, checked on read
- `now` — clock in milliseconds (default `Date.now`)

`clear` deletes keys that start with `prefix`. `keys` lists that prefix and drops an expired entry,
the same way `get` does. An explicit empty prefix clears the whole `Storage`. Invalid JSON throws,
and the value stays. A value without `value`, or with a non-number
`expiresAt`, throws, and the stored string stays. A value that fails `schema` throws, and the
stored string stays. An expired entry is deleted on read.

### `JsonSqliteStorage<ValueType>`

JSON text in SQLite, through Node.js `node:sqlite`. The table is created on first use: `key` text
primary key, `value` text, `expires_at` integer milliseconds. The caller opens the database and
closes it.

**Options:**

- `database` — `DatabaseSync` from `node:sqlite`
- `tableName` — table name (default `cutticat_storages_sqlite_json`)
- `schema` — optional Zod schema, checked on read
- `now` — clock in milliseconds (default `Date.now`)

A missing key is `undefined`. Expiry compares `expires_at` with the clock. A value that is not JSON
throws, and the row stays. A value that fails `schema` throws, and the row stays.

### `JsonPgStorage<ValueType>`

JSONB in PostgreSQL. The table is created on first use: `key` text primary key, `value` jsonb,
`expires_at` timestamptz. An existing table is left as it is. A view hides a row past
`expires_at`. The clock is PostgreSQL `now()`. The pause between deletes belongs to one instance.
The first call of that instance deletes expired rows. Later calls of the same instance wait
`sweepIntervalMs`. The default is one hour. The view hides those rows before the delete.

**Options:**

- `pool` — `pg` pool
- `tableName` — table name (default `cutticat_storages_json_pg`)
- `viewName` — view that hides expired rows (default `<tableName>_live`)
- `expiresAtIndexName` — partial index on `expires_at` (default `<tableName>_expires_at`)
- `sweepIntervalMs` — pause between deletes, in milliseconds (default one hour, per instance)
- `schema` — optional Zod schema, checked on read

Expiry is PostgreSQL `now()` plus the TTL. A value that fails `schema` throws, and the row stays.

## Documentation

See also:

- [Project structure](documents/STRUCTURE.md)
- [Scripts](documents/SCRIPTS.md)
- [Style guide](documents/STYLE_GUIDE.md)
- [Contributing](documents/CONTRIBUTING.md)

The public types and classes also have JSDoc.

## Requirements

- Node.js >= 22.18.0
- pnpm >= 10.17.0
- TypeScript >= 5.9.0
- @cutticat/fs-extras >= 2.0.3 (dependency, for JsonFileStorage)
- @cutticat/code-units >= 1.2.0 (dependency, for the browser blob storage)
- redis >= 6.0.0 (for JsonRedisStorage)
- pg >= 8.0.0 (for JsonPgStorage)
