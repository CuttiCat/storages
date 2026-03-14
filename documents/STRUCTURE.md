# Структура @moontalk/storages

> Организация файлов и директорий библиотеки storages MoonTalk

## Содержание

- [Обзор](#обзор)
- [Корневая директория](#корневая-директория)
- [Конфигурация](#конфигурация)

## Обзор

`@moontalk/storages` — standalone-библиотека для работы с хранилищами (key-value) с поддержкой TTL. Предоставляет интерфейс `Storage`, реализации `InMemoryStorage` и `RedisStorage`, а также `StorageCache` с валидацией через Zod. Собирается в два ESM-модуля: neutral (без Redis) и node (с RedisStorage). Исходники в `lib/`, тесты в `tests/`, артефакты — в `dist/`.

## Корневая директория

```txt
storages/
├── lib/                     # Исходный код библиотеки
├── tests/                   # Тесты
├── documents/               # Документация (SCRIPTS.md, STYLE_GUIDE.md, STRUCTURE.md)
├── dist/                    # Артефакты сборки (генерируется)
│   ├── neutral/             # Без Redis
│   └── node/                # С RedisStorage
├── package.json
├── tsconfig.json
├── tsconfig.build.json
├── tsdown.config.ts
├── biome.json
└── README.md
```

## Конфигурация

- **tsconfig.json** — конфигурация TypeScript (включает `lib/` и `tests/`)
- **tsconfig.build.json** — расширяет tsconfig, только `lib/` для сборки
- **tsdown.config.ts** — сборка: `lib/index.ts` → `dist/neutral/`, `lib/index.node.ts` → `dist/node/` (ESM + d.ts)
- **biome.json** — форматирование и линтинг
