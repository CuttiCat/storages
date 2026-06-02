# Структура @cutticat/storages

> Организация файлов и директорий библиотеки storages CuttiCat

## Содержание

- [Обзор](#обзор)
- [Корневая директория](#корневая-директория)
- [Конфигурация](#конфигурация)

## Обзор

`@cutticat/storages` — standalone-библиотека для работы с хранилищами (key-value) с поддержкой TTL. Предоставляет интерфейс `Storage`, реализации `NullStorage`, `InMemoryStorage`, `FileStorage`, `RedisStorage`, `PgStorage`. Собирается в два ESM-модуля: neutral (Storage, NullStorage, InMemoryStorage) и node (+ FileStorage, RedisStorage, PgStorage). Исходники в `lib/`, тесты в `tests/`, артефакты — в `dist/`.

## Корневая директория

```txt
storages/
├── lib/          # Исходный код библиотеки
├── tests/        # Тесты
├── documents/    # Документация (SCRIPTS.md, STYLE_GUIDE.md, STRUCTURE.md)
├── dist/         # Артефакты сборки (генерируется)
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
