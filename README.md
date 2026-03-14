# @moontalk/storages

Библиотека для работы с key-value хранилищами с поддержкой TTL в проекте MoonTalk.

## Содержание

- [Обзор](#обзор)
- [Установка](#установка)
- [Быстрый старт](#быстрый-старт)
- [Точки входа](#точки-входа)
- [API](#api)
- [Документация](#документация)
- [Требования](#требования)

## Обзор

Библиотека предоставляет интерфейс `Storage` (set, get, delete, clear), реализации `InMemoryStorage` и `RedisStorage`, а также `StorageCache` — кэш с Zod-валидацией и автоматическим TTL. Все хранилища поддерживают опциональное время жизни записей.

## Установка

```bash
pnpm i @moontalk/storages
```

Для использования `RedisStorage` нужен peer dependency:

```bash
pnpm i redis
```

## Быстрый старт

```typescript
import { z } from "zod"
import { InMemoryStorage, StorageCache } from "@moontalk/storages"

const schema = z.object({ id: z.number(), name: z.string() })

const cache = new StorageCache({
  getStorageKey: options => `user:${options.id}`,
  schema,
  ttl: 3600000, // 1 час
})

await cache.trySet({ id: 1 }, { id: 1, name: "John" })
const user = await cache.tryGet({ id: 1 })
```

С Redis:

```typescript
import { createClient } from "redis"
import { RedisStorage, StorageCache } from "@moontalk/storages/node"

const client = createClient({ url: "redis://localhost:6379" })
await client.connect()

const cache = new StorageCache({
  storage: new RedisStorage({ client, prefix: "app:cache:" }),
  getStorageKey: opts => `item:${opts.id}`,
  schema: z.object({ id: z.number(), data: z.string() }),
  ttl: 60000,
})
```

## Точки входа

- **`@moontalk/storages`** — neutral: Storage, InMemoryStorage, StorageCache, schemas. Без Redis.
- **`@moontalk/storages/node`** — node: то же + RedisStorage (требует `redis`).

## API

### Storage (интерфейс)

- `set(key, value, ttl?)` — сохраняет строку с опциональным TTL (мс)
- `get(key)` — возвращает значение или undefined
- `delete(key)` — удаляет запись
- `clear()` — очищает хранилище

### Классы

- `InMemoryStorage` — хранилище в памяти (Map + setTimeout для TTL)
- `RedisStorage` — хранилище на Redis (префикс ключей, TTL через SETEX)
- `StorageCache<KeyType, ValueType>` — кэш с JSON-сериализацией, Zod-валидацией и TTL

### StorageCache опции

- `getStorageKey` — функция генерации ключа (по умолчанию JSON.stringify)
- `storage` — экземпляр Storage (по умолчанию InMemoryStorage)
- `ttl` — время жизни в мс (по умолчанию 1 час)
- `schema` — Zod-схема для валидации (по умолчанию z.unknown())
- `logger` — опциональный логгер

### Типы

- `StorageType` — `"memory" | "redis"`
- `StorageTypeSchema` — Zod enum для валидации типа хранилища

## Документация

Подробная документация:

- [Структура проекта](documents/STRUCTURE.md)
- [Скрипты](documents/SCRIPTS.md)
- [Руководство по стилю](documents/STYLE_GUIDE.md)

Полная документация API доступна в JSDoc-комментариях.

## Требования

- Node.js >= 22.0.0
- pnpm >= 10.17.0
- TypeScript >= 5.9.0
- redis >= 4.7.0 (для RedisStorage)
