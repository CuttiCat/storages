# @cutticat/storages

One key-value API for memory, the browser, files, SQLite, Redis, and Postgres. Store a JSON value
or a byte stream. Pass `JsonStorage` or `BlobStorage`, and the same calls work when the backend
changes.

## Contents

- [Overview](#overview)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Backends](#backends)
- [Entry points](#entry-points)
- [API](#api)
- [Documentation](#documentation)
- [Requirements](#requirements)

## Overview

A record often starts in one place and later moves to another: a test wants memory, the browser
wants `localStorage`, production wants Redis or Postgres. Sometimes that record is a user object.
Sometimes it is a file. This library puts the same key-value methods on each backend, for both
shapes, including a TTL in milliseconds.

`JsonStorage<ValueType>` carries a value: `get`, `set`, `delete`, `clear`, and iteration.
`BlobStorage` carries a `ReadableStream` of bytes, and adds `head` for the size, the media type,
and the timestamps. A function that takes either type does not name a class. Tests construct the
in-memory class. Production constructs Postgres or Redis. `set` still takes `{ ttl }`. Omit `ttl`,
or pass `Infinity`, and the value stays.

A JSON class adds the codec. Pass `schema` and a Zod check runs on read. `keys` stays on the inner
storage. `values` and `entries` read through `get`, so the schema applies to them.
`JsonNullStorage` stores nothing, for a caller that must receive a storage while every write
disappears.

A blob class adds the byte layout. `set` takes the stream and an optional `contentType`. `get`
returns a stream of those bytes. `head` reads the metadata and leaves the body closed.
`BlobNullStorage` stores nothing, the same way the JSON null class does.

## Installation

```bash
pnpm i @cutticat/storages
```

Node.js storages need their peer dependencies:

```bash
pnpm i redis   # JsonRedisStorage and BlobRedisStorage, node-redis 6
pnpm i pg      # JsonPgStorage and BlobPgStorage
```

## Quick start

The function below only knows the base type. Memory satisfies it. So does any other JSON class.

```typescript
import { JsonInMemoryStorage, type JsonStorage } from "@cutticat/storages"

type User = { id: number; name: string }

async function remember(storage: JsonStorage<User>, user: User) {
  await storage.set(`user:${user.id}`, user, { ttl: 60_000 })
  return storage.get(`user:${user.id}`)
}

await remember(new JsonInMemoryStorage<User>(), { id: 1, name: "John" })
```

The same function, with Redis and a schema checked on read:

```typescript
import { z } from "zod"
import { createClient } from "redis"
import { JsonRedisStorage } from "@cutticat/storages/node"

const client = createClient({ url: "redis://localhost:6379" })
await client.connect()

const UserSchema = z.object({ id: z.number(), name: z.string() })
const storage = new JsonRedisStorage({ client, prefix: "app:", schema: UserSchema })

await remember(storage, { id: 1, name: "John" })
```

Bytes use `BlobStorage` the same way. `BlobInMemoryStorage` satisfies the function below. So does
`BlobRedisStorage` or `BlobPgStorage` from `@cutticat/storages/node`.

```typescript
import { BlobInMemoryStorage, type BlobStorage } from "@cutticat/storages"

async function storePhoto(storage: BlobStorage, body: ReadableStream<Uint8Array>) {
  await storage.set("photo", body, { contentType: "image/png", ttl: 60_000 })
  return storage.head("photo")
}

const body = new ReadableStream<Uint8Array>({
  start(controller) {
    controller.enqueue(Uint8Array.from([1, 2, 3]))
    controller.close()
  },
})

await storePhoto(new BlobInMemoryStorage(), body)
```

## Backends

### JSON

| Class | Runs in | Keeps |
| --- | --- | --- |
| `JsonInMemoryStorage` | any runtime | the value by reference, no JSON round-trip |
| `JsonNullStorage` | any runtime | nothing |
| `JsonWebStorage` | browser | `{ value, expiresAt }` in `Storage` |
| `JsonFileStorage` | Node.js | one JSON file per key |
| `JsonSqliteStorage` | Node.js | JSON text in `node:sqlite` |
| `JsonRedisStorage` | Node.js | a JSON string; the TTL is Redis `PX` |
| `JsonPgStorage` | Node.js | a JSONB row; the deadline is PostgreSQL `now()` |

### Blobs

| Class | Runs in | Keeps |
| --- | --- | --- |
| `BlobInMemoryStorage` | any runtime | the bytes and the metadata |
| `BlobNullStorage` | any runtime | nothing |
| `BlobWebStorage` | browser | one packed record in `Storage` |
| `BlobFileStorage` | Node.js | one file per key, the byte record |
| `BlobSqliteStorage` | Node.js | the body in a BLOB column, metadata beside it |
| `BlobRedisStorage` | Node.js | the byte record; the TTL is Redis `PX` |
| `BlobPgStorage` | Node.js | the body in `bytea`, metadata in columns |

`get` returns `undefined` for a missing or expired key, for a JSON value and for a blob. When that
key leaves `keys` depends on the backend. File and browser drop it while listing. Postgres hides
it until a later call deletes the row. Memory drops it when the timer fires. Redis can still list
it until something reads the key. File, browser, and Redis blobs share one byte record. Postgres
and SQLite keep the body in its own column, so `head` does not read it.

## Entry points

- **`@cutticat/storages`** — `JsonStorage`, `JsonSchemaStorage`, `JsonInMemoryStorage`,
  `JsonNullStorage`, and the neutral blobs: `BlobStorage`, `BlobInMemoryStorage`,
  `BlobNullStorage`.
- **`@cutticat/storages/node`** — the neutral entry plus `JsonFileStorage`, `JsonSqliteStorage`,
  `JsonRedisStorage`, `JsonPgStorage`, `BlobFileStorage`, `BlobSqliteStorage`,
  `BlobRedisStorage`, `BlobPgStorage`. `redis` and `pg` are peers. SQLite uses `node:sqlite`.
  Importing this entry loads the `redis` package.
- **`@cutticat/storages/browser`** — the neutral entry plus `JsonWebStorage` and
  `BlobWebStorage`.

`basic` is not an entry. The byte-record helpers stay off the blob barrel.

## API

### `JsonStorage<ValueType>`

- `set(key, value, options?)` — stores a value. `options.ttl` is milliseconds
- `get(key)` — the value, or `undefined` when the key is missing or expired
- `delete(key)` — removes one key. A missing key is not an error
- `clear()` — removes every key this storage owns
- `keys()` — keys this storage owns. Order is undefined
- `values()`, `entries()` — stored records. A key is omitted when `get` returns `undefined`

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
does not read the deadline again. In Node.js the timer does not keep the process alive. The
runtime clamps a delay above 2^31−1 ms (about 24.8 days), so a longer TTL can expire immediately.

### `JsonFileStorage<ValueType>`

One JSON file per key (Node.js). The file body is `{ value, expiresAt }`.

**Options:**

- `rootDir` — directory for the files. Default is `.cutticat/storages/json-file` under the current
  working directory
- `schema` — optional Zod schema, checked on read
- `now` — clock in milliseconds (default `Date.now`)
- `keyToPath` — path relative to `rootDir`. Default is `JsonFileStorage.defaultKeyToPath`: a
  base64url name and a `.json` suffix
- `pathToKey` — relative path back to a key (default `JsonFileStorage.defaultPathToKey`)

`clear` deletes `rootDir` and everything inside it. A missing file is `undefined`. Invalid JSON
throws, and the file stays. A body without `value`, or with a non-number `expiresAt`, throws, and
the file stays. A value that fails `schema` throws, and the file stays. An expired entry is
deleted on read.

`keys` walks `rootDir`, including nested files, skips a file that does not round-trip, and drops
an expired file the same way `get` does, without checking `schema`. The default `keyToPath` is
reversible, so a listed key is the string passed to `set`. A custom `keyToPath` needs `pathToKey`
for that. `values` and `entries` call `get`. When `rootDir` cannot be read, `keys` yields nothing.
The walk uses `@cutticat/fs-extras`.

### `JsonRedisStorage<ValueType>`

JSON strings in Redis. `GET` is read as a buffer through `client.withTypeMapping`. The constructor
needs node-redis 6. A 4.x client throws there.

**Options:**

- `client` — connected Redis client
- `prefix` — prepended to every key (default `cutticat:storages:json-redis:`)
- `schema` — optional Zod schema, checked on read

TTL is milliseconds, sent as `SET` with `expiration` type `PX`. `clear` scans the prefix and
deletes each step. An explicit empty prefix matches every key. `*`, `?`, `[`, and `\` in the
prefix match as those characters. `SCAN` walks the keyspace in steps. `keys` lists the prefix and
does not read values, so an expired key can still appear until Redis drops it on access. A value
that is not JSON throws, and the key stays. A value that fails `schema` throws, and the key stays.

### `JsonWebStorage<ValueType>`

A browser `Storage` (`localStorage`, `sessionStorage`, or the same shape). Each value is
`{ value, expiresAt }`.

**Options:**

- `webStorage` — the `Storage` object (default `localStorage`)
- `prefix` — prepended to every key (default `cutticat:storages:json-web:`)
- `schema` — optional Zod schema, checked on read
- `now` — clock in milliseconds (default `Date.now`)

`clear` deletes keys that start with `prefix`. `keys` lists that prefix and drops an expired
entry, the same way `get` does. An explicit empty prefix clears the whole `Storage`. Invalid JSON
throws, and the value stays. A value without `value`, or with a non-number `expiresAt`, throws,
and the stored string stays. A value that fails `schema` throws, and the stored string stays. An
expired entry is deleted on read.

### `JsonSqliteStorage<ValueType>`

JSON text in SQLite, through Node.js `node:sqlite`. The table is created on first use: `key` text
primary key, `value` text, `expires_at` integer milliseconds. An existing table is left as it is.
A read skips a row past `expires_at`. The deadline is `now` plus the TTL. The pause between
deletes belongs to one instance. The first call of that instance deletes expired rows. Later calls
of the same instance wait `sweepIntervalMs`. The default is one hour. Reads skip those rows before
the delete. The caller opens the database and closes it.

**Options:**

- `database` — `DatabaseSync` from `node:sqlite`
- `tableName` — table name (default `cutticat_storages_json_sqlite`)
- `expiresAtIndexName` — partial index on `expires_at` (default `<tableName>_expires_at`)
- `sweepIntervalMs` — pause between deletes, in milliseconds (default one hour, per instance)
- `now` — clock in milliseconds (default `Date.now`)
- `schema` — optional Zod schema, checked on read

A missing key is `undefined`. A value that is not JSON throws, and the row stays. A value that
fails `schema` throws, and the row stays.

### `JsonPgStorage<ValueType>`

JSONB in PostgreSQL. The table is created on first use: `key` text primary key, `value` jsonb,
`expires_at` timestamptz. An existing table is left as it is. A read skips a row past
`expires_at`. The clock is PostgreSQL `now()`. The pause between deletes belongs to one instance.
The first call of that instance deletes expired rows. Later calls of the same instance wait
`sweepIntervalMs`. The default is one hour. Reads skip those rows before the delete.

**Options:**

- `pool` — `pg` pool
- `tableName` — table name (default `cutticat_storages_json_pg`)
- `expiresAtIndexName` — partial index on `expires_at` (default `<tableName>_expires_at`)
- `sweepIntervalMs` — pause between deletes, in milliseconds (default one hour, per instance)
- `schema` — optional Zod schema, checked on read

Expiry is PostgreSQL `now()` plus the TTL. A value that fails `schema` throws, and the row stays.

### `BlobStorage`

The key-value methods are the ones on `JsonStorage`. The value is a `ReadableStream` of bytes, on
the way in and on the way out. `head(key)` returns metadata, or `undefined` when the key is
missing, and does not open the body.

- `size` — byte length
- `contentType` — media type, when one was stored
- `createdAt`, `modifiedAt` — milliseconds of the `set` that wrote the value. A later `set`
  replaces both

`set` takes `{ ttl, contentType }`. Omit `contentType` and the bytes are stored without a media
type. `BlobNullStorage` ignores the call. The other classes are the blob rows of the table
above: memory, browser `Storage`, a file, SQLite, Redis, and Postgres.
Names, prefixes, and table defaults follow the JSON class on that backend, with `blob` in place of
`json` (`cutticat:storages:blob-redis:`, `cutticat_storages_blob_pg`, and the same pattern for the
rest). Expiry, listing, and `clear` follow that backend too.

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
- @cutticat/fs-extras >= 3.0.0 (dependency, for the file storages)
- @cutticat/code-units >= 1.2.0 (dependency, for BlobWebStorage)
- redis >= 6.0.0 (for the Redis storages)
- pg >= 8.0.0 (for the Postgres storages)
