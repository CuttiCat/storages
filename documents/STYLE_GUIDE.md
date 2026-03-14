# 📝 Руководство по стилю MoonTalk

> Руководство по стилю кода для TypeScript-проектов MoonTalk. Универсальный гайд — можно использовать в любом проекте компании.

## 📋 Содержание

- [Импорты](#-импорты)
- [Языки](#-языки)
- [Именование](#️-именование)
- [Null и Undefined](#-null-и-undefined)
- [Типы и интерфейсы](#-типы-и-интерфейсы)
- [Файлы](#-файлы)
- [Форматирование](#-форматирование)
- [Рекомендации](#-рекомендации)
- [Нарушения правил](#️-нарушения-правил)

## 📦 Импорты

### Порядок импортов

Импорты должны быть организованы в следующем порядке (без пустых строк между импортами; они образуют один непрерывный блок):

1. **Встроенные модули Node.js** (с префиксом `node:`)
2. **Сторонние библиотеки** (third-party)
3. **Пакеты монорепо** (например, `@moontalk/library-text`, `@moontalk/library-types`)
4. **Модули внутри подпроекта** (через алиас `@/`)

   Если в монорепо есть основное приложение и вспомогательная библиотека (например, `app` и `lib`), **импорты из `@/app` должны идти перед импортами из `@/lib`**.

```typescript
// ✅ Правильно
import { Readable } from "node:stream"
import { randomUUID } from "node:crypto"
import { useState, useEffect } from "react"
import { toCamelCase } from "@moontalk/library-text"
import type { DeepReadonly } from "@moontalk/library-types"
import { MyComponent } from "@/app/components/MyComponent.js"
import type { ComponentProps } from "@/lib/types.js"
import { helper } from "./helper.js"
```

### Использование алиаса `@/`

- **В проектах с алиасом `@/`**: используйте его для импортов вместо длинных относительных путей
- **Относительные импорты**: только для соседних файлов (один уровень вверх `../`)
- **Строго избегать**: относительных импортов на два уровня и выше (`../../`)

```typescript
// ✅ Правильно
import { MyComponent } from "@/components/MyComponent.js"
import { helper } from "@/lib/utils.js"
import { helper } from "./helper.js"

// ⚠️ Допустимо, но предпочтительнее @/
import { helper } from "../utils/helper.js"

// ❌ Неправильно
import { something } from "../../lib/something.js"
```

### Расширения файлов

Всегда указывайте расширение `.js` в импортах (даже для TypeScript-файлов), если в проекте включён `verbatimModuleSyntax`.

```typescript
// ✅ Правильно
import { MyComponent } from "@/components/MyComponent.js"

// ❌ Неправильно
import { MyComponent } from "@/components/MyComponent"
```

### Импорт типов

Используйте `import type` для импорта только типов:

```typescript
// ✅ Правильно
import type { ComponentProps } from "react"
import { useState, type FC } from "react"
import type { DeepReadonly } from "@moontalk/library-types"
```

## 🌐 Языки

### English-first

**Весь код и все сообщения, которые генерирует код, — на английском.** Разработка ведётся в режиме english-first:

- Имена переменных, функций, типов, классов
- Сообщения, не предназначенные для конечного пользователя (внутренние ошибки, логи и т.п.) — можно хардкодить на английском
- Сообщения для пользователя — желательно локализовывать
- Коммиты, названия веток, PR

### JSDoc

**JSDoc-комментарии пишутся на русском.**

- **Обязателен** для всего публичного API модулей (экспортируемые функции, типы, классы)
- **Опционален, но желателен** для приватных сущностей

Формат:

- **Однострочный**: `/** Комментарий */`
- **Многострочный**:

```typescript
/**
 * Очень длинный комментарий,
 * описывающий функцию или тип.
 */
```

```typescript
// ✅ Правильно (однострочный)
/** Преобразует строку в camelCase */
export function toCamelCase(value: string): string {}

// ✅ Правильно (многострочный)
/**
 * Загружает данные пользователя по идентификатору.
 * Кэширует результат на 5 минут.
 */
export async function fetchUser(id: string): Promise<User> {}

// ❌ Неправильно (однострочный с лишними переносами)
/**
 * Короткий комментарий
 */
export function format() {}
```

### Комментарии в коде

**Обычные комментарии желательно писать на русском.** Комментарии, делящие код на секции, — на английском (как в примерах: State, Effects, Handlers, Render, Utils).

```typescript
// ✅ Правильно (секционный комментарий — английский)
export const MyComponent = () => {
  // State

  const [value, setValue] = useState(0)

  // Объяснение неочевидной логики — русский
  // Нужно синхронизировать с сервером из-за кэширования
  useEffect(() => {
    syncWithServer()
  }, [value])

  // Render

  return <div>{value}</div>
}
```

## 🏷️ Именование

### Константы

Все константы должны быть в **camelCase**:

```typescript
// ✅ Правильно
export const defaultConfigNames: readonly string[] = ["config.json"]
export const defaultTimeout: number = 5000
export const secondsPer = {
  minute: 60,
  hour: 60 * 60,
}

// ❌ Неправильно
export const DEFAULT_CONFIG_NAMES = ["config.json"]
export const DefaultConfigNames = ["config.json"]
```

### Типы, интерфейсы и классы

Используйте **PascalCase** для:

- Типов (`type`)
- Интерфейсов (`interface`)
- Классов

```typescript
// ✅ Правильно
export type ComponentProps = {}
export type UserMetadata = {}
export interface ApiResponse {}
export class ApiClient {}

// ❌ Неправильно
export type componentProps = {}
export type userMetadata = {}
```

### Приватные поля и методы класса

Приватные поля и методы должны начинаться с **подчёркивания** (`_`):

```typescript
// ✅ Правильно
export class ApiClient {
  private readonly _baseUrl: string
  private readonly _timeout: number

  private _makeRequest() {}
}

// ❌ Неправильно
export class ApiClient {
  private readonly baseUrl: string
  private makeRequest() {}
}
```

### Функции и переменные

Используйте **camelCase** для функций и переменных:

```typescript
// ✅ Правильно
export function handleClick() {}
export function formatDate() {}
const userId = "123"

// ❌ Неправильно
export function HandleClick() {}
export function format_date() {}
```

### Именование файлов

- **Примитивы shadcn/ui** (при использовании): `kebab-case.tsx` (как генерирует shadcn — для простоты, например `button.tsx`, `checkbox.tsx`)
- **Компоненты, классы, схемы, типы**: `PascalCase` — когда файл целиком посвящён одной сущности (например `Badge.tsx`, `UserTable.tsx`, `DatabaseSchema.ts`). Если в файле много классов и нет одного явного центрального — `kebab-case`
- **Хуки**: `kebab-case.ts` (например `use-map-variant.ts`)
- **Всё остальное**: `kebab-case` (утилиты, хелперы и т.п.)
- **camelCase в названиях файлов не использовать** (кроме сгенерированных внешней зависимостью)

## 🔢 Null и Undefined

### Предпочтение undefined

**Всегда предпочитайте `undefined` вместо `null`**, за исключением:

1. Проверок на nullability (когда нужно явно проверять `== null`)
2. Работы со сторонним кодом (например, внешние API, браузерные API)
3. Специфических случаев, когда это действительно оправдано

```typescript
// ✅ Правильно
export type UserMetadata = {
  name: string | undefined
  email: string | undefined
  age: number | undefined
}

function getUser(id: string): Promise<UserMetadata | undefined> {
  // ...
}

// Проверка на nullability (допустимо)
if (value == null) {
  throw new Error("Value is required")
}

// Работа с браузерными API (допустимо, они могут возвращать null)
const element = document.getElementById("id") ?? undefined
```

**Важно:** Предпочтение `undefined` вместо `null` означает выбор значения, а не синтаксиса. Использование `?` или `| undefined` в типах зависит от контекста. Если в проекте есть утилита `FullyUndefinable` — предпочтительно использовать её для поддержки обоих вариантов.

### Использование операторов

- Используйте `??` для задания значений по умолчанию
- Используйте `== null` для проверки на `null` или `undefined`
- Используйте `?.` для опциональной цепочки

```typescript
// ✅ Правильно
const name = user.name ?? undefined
const userId = user.id ?? "none"
logger?.debug(`User: ${userId}`)

if (value == null) {
  throw new Error("Value is required")
}
```

## 🔷 Типы и интерфейсы

### type vs interface

**Предпочтительно использовать `type` для всех объектных типов.** Используйте `interface` только в редких случаях, когда требуется declaration merging (расширение существующих типов из внешних библиотек).

- Используйте `type` для всех объектных типов, union-типов, пересечений и других сложных типов
- Используйте `export type` для экспорта типов
- Используйте `interface` только для расширения внешних типов через declaration merging

```typescript
// ✅ Правильно (используйте type для всех типов)
export type ComponentProps = {
  title: string
  description?: string | undefined
}

export type UserMetadata = {
  id: string
  name: string | undefined
}

export type Status = "pending" | "success" | "error"

// ✅ Правильно (interface только для declaration merging)
declare module "react" {
  interface CSSProperties {
    "--custom-property"?: string | undefined
  }
}

// ❌ Неправильно (использование interface вместо type)
export interface ComponentProps {
  title: string
}

// ✅ Правильно
export type ComponentProps = {
  title: string
}
```

### Опциональные свойства

**В 90% случаев предпочтительно поддерживать оба способа записи опциональных свойств** (`?` и `| undefined`). Если в проекте есть утилита `FullyUndefinable` — используйте её.

В объектных типах явно указывайте `| undefined` для опциональных свойств:

```typescript
// ✅ Правильно
export type UserMetadata = {
  id: string
  name: string | undefined
  email: string | undefined
  age: number | undefined
}

// ⚠️ Допустимо, но предпочтительнее FullyUndefinable (если доступна в проекте)
export type UserMetadata = {
  id: string
  name?: string | undefined
  email?: string | undefined
}
```

В полях класса использование `?` допустимо:

```typescript
// ✅ Правильно
export class ApiClient {
  public readonly timeout?: number
  private readonly _logger?: Logger | undefined
}
```

### Утилиты типов

Если в проекте есть библиотека типов (например `@moontalk/library-types`), используйте утилиты:

- `DeepReadonly<T>` — для глубоко readonly-типов
- `FullyUndefinable<T>` — для полностью опциональных типов (поддерживает и `?`, и `| undefined`)

#### Использование FullyUndefinable

`FullyUndefinable` позволяет поддерживать оба способа записи опциональных свойств (`?` и `| undefined`), делая типы более гибкими:

```typescript
// ✅ Правильно (прямое применение, если утилита доступна в проекте)
import type { FullyUndefinable } from "@moontalk/library-types"

export type ApiOptions = FullyUndefinable<{
  baseUrl: string
  timeout: number
  retries: number
}>

// Теперь можно использовать оба варианта:
const options1: ApiOptions = { baseUrl, timeout } // ✅
const options2: ApiOptions = { baseUrl: baseUrl, timeout: timeout, retries: undefined } // ✅
```

#### Пересечение типов с FullyUndefinable

Чтобы расширить базовый тип дополнительными опциональными полями, используйте пересечение (`&`):

```typescript
// ✅ Правильно (расширение базового типа)
import type { FullyUndefinable } from "@moontalk/library-types"

export type ApiOptions = FullyUndefinable<{
  baseUrl: string
  timeout: number
}>

export type ExtendedApiOptions = ApiOptions &
  FullyUndefinable<{
    retries: number
    headers: Record<string, string>
  }>
```

## 📄 Файлы

### Структура файла

Файлы должны быть организованы в следующем порядке:

1. Импорты (в указанном порядке)
2. Типы и интерфейсы
3. Константы
4. Функции/компоненты
5. Экспорты

```typescript
// ✅ Правильно
import { useState, useEffect } from "react"
import type { ComponentProps } from "react"
import { toCamelCase } from "@moontalk/library-text"
import type { UserMetadata } from "@/lib/types.js"

export type MyComponentProps = {
  title: string
  onAction?: (() => void) | undefined
}

const defaultTitle = "Default"

export function MyComponent({ title, onAction }: Readonly<MyComponentProps>) {
  // ...
}
```

### Структура React-компонента

При использовании React компоненты должны быть организованы в следующем порядке:

1. **State** — объявления состояния (useState, useRef)
2. **Effects** — эффекты (useEffect)
3. **Handlers** — обработчики событий (useCallback)
4. **Render** — JSX-разметка
5. **Utils** — вспомогательные функции (только для этого компонента)

```typescript
// ✅ Правильно
export const MyComponent: FC<Props> = ({ value, onChange }) => {
  // State

  const [internalValue, setInternalValue] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)

  // - Effects

  useEffect(() => {
    setInternalValue(value)
  }, [value])

  // - Handlers

  const handleChange = useCallback(
    (newValue: string) => {
      setInternalValue(newValue)
      onChange?.(newValue)
    },
    [onChange]
  )

  // Render

  return (
    <div>
      <input ref={inputRef} value={internalValue} onChange={e => handleChange(e.target.value)} />
    </div>
  )

  // Utils

  function formatValue(value: string) {
    return value.trim()
  }
}
```

### Экспорты

**Всё экспортируемое должно экспортироваться сразу (inline export):**

```typescript
// ✅ Правильно
export const MyComponent = () => {
  // ...
}

export type MyComponentProps = {
  // ...
}

export type MyType = string | number

// ❌ Неправильно
const MyComponent = () => {
  // ...
}

export { MyComponent }
```

## 🎨 Форматирование

### Настройки Biome

Рекомендуется использовать [Biome](https://biomejs.dev/) для форматирования. Основные настройки:

- **Отступ**: 2 пробела
- **Ширина строки**: 100 символов
- **Стиль кавычек**: двойные кавычки
- **Точка с запятой**: только где необходимо (`asNeeded`)
- **Завершающие запятые**: стиль ES5

### Комментарии

Используйте комментарии для организации кода. Язык комментариев — см. [Языки](#-языки): секционные на английском, остальные на русском.

```typescript
// ✅ Правильно
export const MyComponent = () => {
  // State

  const [value, setValue] = useState(0)

  // - Effects

  useEffect(() => {
    // ...
  }, [])

  // - Handlers

  const handleClick = useCallback(() => {
    // ...
  }, [])

  // Render

  return <div>...</div>

  // Utils

  function helperFunction() {
    // ...
  }
}
```

**Комментарии, разделяющие код на секции (включая подсекции, например `// - Public`), должны быть отделены от остального кода пустыми строками с обеих сторон.** Исключение: если комментарий в начале блока кода (идёт на следующей строке после `{`), то пустая строка сверху не нужна:

```typescript
// ✅ Правильно
export const MyComponent = () => {
  // State

  const [value, setValue] = useState(0)

  // - Effects

  useEffect(() => {
    // ...
  }, [])

  // Render

  return <div>...</div>
}

// ✅ Правильно (комментарий в начале блока)
function processData() {
  // Initialize

  const data = []

  // Process

  data.forEach(item => {
    // ...
  })
}
```

### Пустые строки

Используйте пустые строки для разделения логических блоков:

- Между секциями класса
- Между функциями/методами

**Объявления переменных, ветвления, try-catch, циклы и объявления функций должны быть отделены от выражений пустой строкой.** Можно пропустить, если это улучшает читаемость:

- В коротких участках кода, чтобы не раздувать их
- В местах, где близость к объявлениям переменных помогает лучше понять связь следующего кода, но для этого лучше разделять код на секции с помощью комментариев

```typescript
// ✅ Правильно
const value = getValue()

if (value > 0) {
  processValue(value)
}

// ✅ Правильно (короткий участок кода)
const value = getValue()
if (value > 0) processValue(value)

// ✅ Правильно (с секциями)
export const Component = () => {
  // State

  const value = getValue()

  // Render

  return <div>{value}</div>
}
```

**Последовательные управляющие конструкции (try-catch, циклы, ветвления) должны быть разделены переносами строк, если они не записаны в одну строку:**

```typescript
// ✅ Правильно
if (a) b
if (c) d

// ✅ Правильно
if (a)
  b

if (c)
  d

// ❌ Неправильно (неравномерное форматирование)
if (a)
  b
if (c) d

// ✅ Правильно (с фигурными скобками для явного выравнивания)
if (a) {
  b
}

if (c) {
  d
}
```

### Switch vs If-Else

**Предпочитайте `switch-case` вместо `if-else`, особенно при трёх и более вариантах:**

```typescript
// ✅ Правильно
function getStatusColor(status: string) {
  switch (status) {
    case "success":
      return "green"

    case "error":
      return "red"

    case "warning":
      return "yellow"

    default:
      return "gray"
  }
}

// ⚠️ Допустимо для двух вариантов
if (status === "success") return "green"
else return "red"

// ❌ Неправильно для трёх и более вариантов
if (status === "success") return "green"
else if (status === "error") return "red"
else if (status === "warning") return "yellow"
else return "gray"
```

### Фигурные скобки в управляющих конструкциях

**Предпочитайте `for`, `if` и `while` без фигурных скобок, если они содержат только одно выражение.** Для последовательных `if` используйте фигурные скобки, если форматтер задаёт разное выравнивание:

```typescript
// ✅ Правильно
if (a) b
if (c) d

// ✅ Правильно
if (a)
  b

if (c)
  d

// ❌ Неправильно (неравномерное форматирование)
if (a)
  b
if (c) d

// ✅ Правильно (с фигурными скобками для явного выравнивания)
if (a) {
  b
}

if (c) {
  d
}
```

### Hoisting функций

В JavaScript/TypeScript функции объявляются с **hoisting** (подъёмом), поэтому их можно определять после использования. Это допустимо и является стилистическим выбором:

```typescript
// ✅ Правильно (утилиты после использования)
export const Component = () => {
  const value = helperFunction()

  return <div>{value}</div>

  // Utils
  function helperFunction() {
    return "value"
  }
}

// ✅ Правильно (утилиты до использования)
export const Component = () => {
  function helperFunction() {
    return "value"
  }

  const value = helperFunction()

  return <div>{value}</div>
}
```

**Утилиты, используемые только в одном компоненте, должны быть определены в конце этого компонента** (после секции Render), чтобы не загромождать начало компонента второстепенными деталями.

## 💡 Рекомендации

### Обработка ошибок

Используйте стандартный Error для ошибок:

```typescript
// ✅ Правильно
if (value == null) {
  throw new Error("Value is required")
}
```

### Проверки на nullability

Используйте `== null` для проверки на `null` или `undefined`:

```typescript
// ✅ Правильно
if (value == null) {
  throw new Error("Value is required")
}

if (user == null) return undefined
```

### Использование Readonly и DeepReadonly

Используйте `Readonly` и `DeepReadonly` (если доступен в проекте) для параметров, когда переданный объект не должен изменяться — для более явного API. `DeepReadonly` — для вложенных объектов. Для массивов и объектов-констант — встроенный `readonly`:

```typescript
// ✅ Правильно (параметры)
export function processUser(user: Readonly<User>) {}
export function processConfig(config: DeepReadonly<Config>) {}  // DeepReadonly — из библиотеки типов проекта

// ✅ Правильно (константы)
export const defaultConfigNames: readonly string[] = ["config.json"]
const readonlyData: readonly number[] = [1, 2, 3]
```

### Экспорт типов

Всегда используйте `export type` для экспорта типов:

```typescript
// ✅ Правильно
export type UserMetadata = {}
export type ComponentProps = {}
export type ApiOptions = {}

// ❌ Неправильно (использование interface)
export interface UserMetadata {}
```

### Оптимизация производительности в React

При использовании React применяйте `useCallback` и `useMemo` для оптимизации:

```typescript
// ✅ Правильно
const handleClick = useCallback(() => {
  // обработчик
}, [dependencies])

const memoizedValue = useMemo(() => expensiveCalculation(), [dependencies])

// ❌ Неправильно (создание новой функции при каждом рендере)
const handleClick = () => {
  // обработчик
}

// ❌ Неправильно (избыточные фигурные скобки и return)
const memoizedValue = useMemo(() => {
  return expensiveCalculation()
}, [dependencies])
```

**Используйте `useCallback` для:**

- Обработчиков событий, передаваемых в дочерние компоненты
- Функций, используемых в зависимостях других хуков

**Используйте `useMemo` для:**

- Тяжёлых вычислений
- Значений, используемых в зависимостях других хуков

### Стрелочные функции (лямбды)

**По возможности пишите лямбды без фигурных скобок и `return`, если это одно выражение:**

```typescript
// ✅ Правильно
const doubled = numbers.map(n => n * 2)
const filtered = items.filter(item => item.isActive)
const handleClick = () => setValue(value + 1)
const memoized = useMemo(() => expensiveCalculation(), [deps])

// ❌ Неправильно (избыточные фигурные скобки и return)
const doubled = numbers.map(n => {
  return n * 2
})
const handleClick = () => {
  setValue(value + 1)
}
const memoized = useMemo(() => {
  return expensiveCalculation()
}, [deps])

// ✅ Правильно (несколько выражений — нужны фигурные скобки)
const processed = items.map(item => {
  const processed = processItem(item)
  return processed.value
})
```

## ⚠️ Нарушения правил

### Проверка соответствия

Для проверки соответствия стилю используйте линтер и форматтер проекта (например Biome):

```bash
# Линтинг
pnpm run lint   # или npm run lint / yarn lint

# Автоисправление
pnpm run lint:fix

# Форматирование
pnpm run format
```

### Частые нарушения

При ревью кода обращайте внимание на следующее:

1. **Код и сообщения не на английском**: Имена, строки, коммиты — english-first
2. **Отсутствие JSDoc у публичного API**: Обязателен для экспортируемых функций, типов, классов
3. **JSDoc не на русском**: Документация к API пишется на русском
4. **Секционные комментарии на русском**: State, Effects, Handlers, Render, Utils — на английском
5. **Неправильный формат JSDoc**: Однострочные — `/** Текст */`, многострочные — с `*` на каждой строке
6. **camelCase в названиях файлов**: Не использовать (кроме сгенерированных)
7. **Относительные импорты `../../`**: Всегда заменяйте на `@/`
8. **Константы в UPPER_CASE или PascalCase**: Должны быть в camelCase
9. **Приватные поля без подчёркивания**: Все приватные поля должны начинаться с `_`
10. **Использование `null` вместо `undefined`**: Предпочитайте `undefined`, кроме работы со сторонним кодом
11. **Параметры без `Readonly`/`DeepReadonly`**: Объектные параметры, которые не должны изменяться, оборачивайте в `Readonly` или `DeepReadonly` (если доступен) для более явного API
12. **Опциональные свойства без `| undefined`**: Всегда явно указывайте `| undefined` для опциональных свойств
13. **Использование `if-else` вместо `switch-case`**: При трёх и более вариантах предпочитайте `switch-case`
14. **Неравномерное форматирование управляющих конструкций**: Последовательные `if` должны быть отформатированы одинаково
15. **Экспорты в конце файла**: Используйте inline export вместо экспортов в конце файла
16. **Отсутствие секций в React-компонентах** (при использовании React): Используйте комментарии для разделения секций (State, Effects, Handlers, Render, Utils)
17. **Отсутствие оптимизации в React** (при использовании React): Используйте `useCallback` и `useMemo` для обработчиков и тяжёлых вычислений
18. **Избыточные фигурные скобки в лямбдах**: Пишите лямбды без фигурных скобок и `return`, если это одно выражение
19. **Комментарии без разделения пустыми строками**: Секционные комментарии должны быть отделены пустыми строками с обеих сторон (кроме начала блока)

### Автоматическая проверка

При использовании Biome большинство правил форматирования применяются автоматически при запуске `pnpm run lint:fix` (или аналога в проекте).

---

> 💡 **Совет**: При сомнениях в стиле обращайтесь к существующему коду в проекте или к этому руководству. Последовательность важнее идеальности.
