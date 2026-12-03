# apps/api — сервер PRism

REST API на Express 5, Prisma 6 и PostgreSQL 17, очередь BullMQ на Redis 7. Один код запускается двумя процессами:

- `src/server.js` — HTTP-сервер: принимает запросы и вебхуки, отдаёт отчёты и SSE;
- `src/worker.js` — воркер очереди: выполняет анализы, запрашивает мнение LLM, запускает ретеншн по расписанию.

## Как проходит запрос

```text
HTTP → app.js (requestId, helmet, CORS, JSON до 1 МБ, лимиты)
     → routes/*.routes.js (requireAuth, requireRole, requireFlag, validate)
     → controllers/*.controller.js (разбирает req, вызывает сервис, формирует ответ)
     → services/*.service.js (бизнес-логика, транзакции, аудит)
     → analyzer (чистые функции: правила, скор, вердикт) · integrations (GitHub, LLM) · queue
     → middleware/errorHandler.js (любая ошибка → единый формат { error: { code, message, details, requestId } })
```

Контроллеры тонкие: в них нет SQL и бизнес-правил, только разбор запроса и HTTP-коды. Поэтому сервисы тестируются без HTTP, а движок — вообще без базы и сети.

## Папки

| Папка                     | Что внутри                                                                                             | Подробно                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| `src/config`              | Переменные окружения (Zod), логгер pino, клиенты Prisma и Redis, флаги функций                         | [README](src/config/README.md)              |
| `src/routes`              | Карта URL → middleware → контроллер, 14 файлов маршрутов                                               | [README](src/routes/README.md)              |
| `src/controllers`         | По контроллеру на группу маршрутов; описаны в README маршрутов                                         | [routes/README](src/routes/README.md)       |
| `src/middleware`          | Аутентификация, роли, валидация, лимиты, проверка Origin, ошибки                                       | [README](src/middleware/README.md)          |
| `src/services`            | Бизнес-логика: анализы, авторизация, репозитории, правила, статистика, симулятор, доверие, аудит       | [README](src/services/README.md)            |
| `src/analyzer`            | Движок: 20 правил в 7 категориях, контекст PR, метрики, скоринг                                        | [README](src/analyzer/README.md)            |
| `src/integrations/github` | Живой клиент GitHub, клиент фикстур, GitHub App, подпись вебхуков, кэш и лимиты                        | [README](src/integrations/github/README.md) |
| `src/integrations/llm`    | Провайдеры LLM, промпт с изоляцией данных, бюджет и кэш, схема ответа                                  | [README](src/integrations/llm/README.md)    |
| `src/queue`               | Очереди BullMQ, задачи анализа, LLM и ретеншна, публикация событий                                     | [README](src/queue/README.md)               |
| `src/realtime`            | Server-Sent Events и одноразовые билеты на поток                                                       | [README](src/realtime/README.md)            |
| `src/metrics`             | Метрики Prometheus для `/metrics`                                                                      | [README](src/metrics/README.md)             |
| `src/docs`                | Генерация OpenAPI из Zod-схем и Swagger UI на `/api/docs`                                              | [README](src/docs/README.md)                |
| `src/utils`               | Ошибки HTTP, пагинация, криптография, безопасная выдача пользователя                                   | [README](src/utils/README.md)               |
| `prisma`                  | Схема базы, миграции, сид                                                                              | [README](prisma/README.md)                  |
| `fixtures`                | 6 эталонных PR, сохранённые ответы LLM, примеры вебхуков                                               | [README](fixtures/README.md)                |
| `scripts`                 | `generate-openapi.js`, `record-fixtures.js`, `webhooks.js` (smee), `seed-rules.js` (правила для прода) | ниже                                        |
| `tests`                   | Юнит- и интеграционные тесты Vitest, отдельная база `prism_test`                                       | [README](tests/README.md)                   |

## Команды

Запускаются из корня репозитория с `-w @prism/api` или из этой папки.

| Команда                   | Что делает                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`             | API с перезапуском при изменениях (`node --watch`), переменные из `.env`                   |
| `npm run worker`          | Воркер очереди с перезапуском                                                              |
| `npm test`                | Все тесты API                                                                              |
| `npm run test:coverage`   | Тесты с порогом покрытия 80% (`analyzer` — 90%)                                            |
| `npm run db:migrate`      | Новая миграция после изменения `schema.prisma`                                             |
| `npm run db:deploy`       | Применить миграции                                                                         |
| `npm run db:seed`         | Сид: 2 аккаунта, 20 правил, 6 эталонов; демо-история — только при `SEED_DEMO_HISTORY=true` |
| `npm run db:reset`        | Удалить все данные, применить миграции, запустить сид                                      |
| `npm run openapi`         | Записать `openapi.json` (54 операции)                                                      |
| `npm run fixtures:record` | Записать новые фикстуры из живого GitHub (нужен `GITHUB_TOKEN`)                            |
| `npm run webhooks`        | Переслать вебхуки GitHub через smee.io на `localhost:3000`                                 |

## Скрипты

- `generate-openapi.js` собирает документ OpenAPI тем же кодом, что и Swagger UI, и записывает его в `openapi.json`. Этот файл есть в `.gitignore`: он генерируется в CI.
- `record-fixtures.js` скачивает PR, файлы, коммиты и профиль автора через живой клиент и сохраняет их в формате, который читает клиент фикстур.
- `webhooks.js` запускает smee-клиент: GitHub не может достучаться до `localhost`, а smee.io принимает вебхук и пересылает его на ваш компьютер.
- `seed-rules.js` записывает только 20 правил через `upsert`, без демо-пользователей. Используется в прод-миграции. Веса, изменённые в админке, при повторном запуске сохраняются.

## Docker

`Dockerfile` собирает один образ для API и воркера: цель `runtime` (только продакшен-зависимости, пользователь `node`, проверка здоровья через `/api/health`) и цель `migrate` (миграции и сид). Подробно — [`infra/README.md`](../../infra/README.md).
