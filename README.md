# @cutticat/storages

Библиотека для работы с key-value хранилищами с поддержкой TTL в проекте CuttiCat.

## Содержание

- [Обзор](#обзор)
- [Установка](#установка)
- [Быстрый старт](#быстрый-старт)
- [Точки входа](#точки-входа)
- [API](#api)
- [Документация](#документация)
- [Требования](#требования)

## Обзор

Библиотека предоставляет интерфейс `Storage<T>` (set, get, delete, clear) и реализации:

- **NullStorage** — пустое хранилище (для тестов и моков)
- **InMemoryStorage** — хранит значения в памяти (любой тип, без сериализации)
- **FileStorage** — хранит JSON-файлы на диске (Node.js)
- **RedisStorage** — хранит JSON в Redis с опциональной Zod-валидацией
- **PgStorage** — хранит JSON в PostgreSQL с опциональной Zod-валидацией

Все хранилища поддерживают опциональное время жизни записей (TTL).

## Установка

```bash
pnpm i @cutticat/storages
```

Для использования хранилищ Node.js нужны peer dependencies:

```bash
pnpm i redis   # для RedisStorage
pnpm i pg      # для PgStorage
```

`FileStorage` использует `@cutticat/fs-extras` (входит в зависимости).

## Быстрый старт

```typescript
import { InMemoryStorage } from "@cutticat/storages"

const storage = new InMemoryStorage<string>()
await storage.set("key", "value", 60000)
const value = await storage.get("key")
```

С Redis и Zod-схемой:

```typescript
import { z } from "zod"
import { createClient } from "redis"
import { RedisStorage } from "@cutticat/storages/node"

const client = createClient({ url: "redis://localhost:6379" })
await client.connect()

const schema = z.object({ id: z.number(), name: z.string() })
const storage = new RedisStorage({
  client,
  prefix: "app:",
  schema,
})

await storage.set("user:1", { id: 1, name: "John" }, 60000)
const user = await storage.get("user:1")
```

## Точки входа

- **`@cutticat/storages`** — neutral: Storage, InMemoryStorage, NullStorage.
- **`@cutticat/storages/node`** — node: то же + FileStorage, RedisStorage, PgStorage (требуют `redis` / `pg`).

## API

### `Storage<T>` (интерфейс)

- `set(key, value, ttl?)` — сохраняет значение с опциональным TTL (мс)
- `get(key)` — возвращает значение или undefined
- `delete(key)` — удаляет запись
- `clear()` — очищает хранилище

### `NullStorage<T>`

Пустое хранилище: ничего не сохраняет, всегда возвращает undefined. Для тестов и моков.

### `InMemoryStorage<T>`

Хранилище в памяти. Хранит значения как есть (без JSON). Подходит для любых типов.

### `FileStorage<T>`

Хранилище на файловой системе (Node.js). Сохраняет каждое значение в отдельный JSON-файл. Использует `@cutticat/fs-extras`.

**Опции:**

- `rootDir` — корневая директория для файлов
- `schema` — опциональная Zod-схема для валидации при чтении
- `throwOnParseError` — при true выбрасывает ошибку при невалидных данных (по умолчанию false)
- `throwOnReadError` — при true выбрасывает ошибку при ошибке чтения файла (по умолчанию false)
- `now` — функция для получения текущего времени (по умолчанию `Date.now`, полезна для тестов)
- `keyToPath` — функция преобразования ключа в путь к файлу (по умолчанию base64url, полезна для тестов)

### `RedisStorage<T>`

Хранилище на Redis. Сериализует в JSON при записи, десериализует при чтении.

**Опции:**

- `client` — Redis-клиент
- `prefix` — префикс для всех ключей
- `schema` — опциональная Zod-схема для валидации при чтении
- `throwOnParseError` — при true выбрасывает ошибку при невалидных данных (по умолчанию false, возвращает undefined)

### `PgStorage<T>`

Хранилище на PostgreSQL. Сериализует в JSON при записи, десериализует при чтении. Создаёт таблицу при первом обращении.

**Опции:**

- `pool` — пул соединений pg
- `tableName` — имя таблицы (по умолчанию `cutticat_pg_storage`)
- `schema` — опциональная Zod-схема для валидации при чтении
- `throwOnParseError` — при true выбрасывает ошибку при невалидных данных (по умолчанию false, возвращает undefined)
- `now` — функция для получения текущего времени (по умолчанию `Date.now`, полезна для тестов)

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
- pg >= 8.0.0 (для PgStorage)
