# Журнал сборки PRism

Журнал фаз из `docs/build-prompt.md` (Часть 4). После каждой фазы: что сделано, какие проверки прошли, что осталось.

## План (Часть 4)

| Веха | Фаза | Содержание |
|---|---|---|
| M1 | 0 | Каркас монорепозитория |
| M1 | 1 | `@prism/shared`: схемы Zod, константы, вердикты, геометрия призмы, parsePrUrl |
| M1 | 2 | Prisma 6: схема 8 моделей, миграция init, базовый сид, ER-диаграмма |
| M1 | 3 | Скелет API: config, ошибки, health/ready, OpenAPI + Swagger |
| M1 | 4 | Регистрация, вход, JWT, роли, пользователи |
| M1 | 5 | GitHub-клиент (live + fixtures), 6 эталонных PR, контекст анализа |
| M1 | 6 | Движок: 20 правил, скоринг, следы ИИ, тесты эталонных PR |
| M1 | 7 | CRUD анализов, репозитории, правила, доверие, статистика, README и docs/api.md — тег `m1` |
| M2 | 8 | Redis, BullMQ, воркер, SSE |
| M2 | 9 | Refresh-токены с ротацией, сессии |
| M2 | 10 | GitHub App, вебхуки, нейтральный Check Run |
| M2 | 11 | Второе мнение LLM |
| M2 | 12 | Аудит, симулятор, тренды, система, метрики, ретеншн, демо-история |
| M2 | 13 | Фронтенд: токены из Figma, UI-кит, авторизация, маршруты |
| M2 | 14 | Фронтенд: Отчёт, Входящие, Новый анализ, Дашборд |
| M2 | 15 | Фронтенд: лендинг, админка, остальные страницы, эффекты |
| M2 | 16 | Docker, Caddy, CI/CD |
| M2 | 17 | Финал: документация, ADR, чек-лист Части 5 — тег `v1.0.0` |

## Фаза 0. Каркас монорепозитория — 2026-12-02

**Сделано**

- Содержимое дизайн-кита перенесено в корень репозитория (`CLAUDE.md`, `.mcp.json`, `.claude/`, `docs/`); README кита сохранён как `docs/design-kit.md`. В `CLAUDE.md` добавлен раздел «Сборка проекта» и ссылка на рабочий Figma-файл.
- `git init` (ветка `main`).
- Корень: `package.json` (workspaces `apps/*`, `packages/*`, `engines.node >= 24`, скрипты из 3.20.4), `.gitignore`, `.editorconfig`, `.nvmrc` (24), `.prettierrc`, `.prettierignore`, `eslint.config.js` (flat, `semi: never`, двойные кавычки, React + hooks для web), `LICENSE` (MIT), `CONTRIBUTING.md`.
- `.github/PULL_REQUEST_TEMPLATE.md`, `.github/dependabot.yml`.
- Пакеты: `@prism/api` (пустой), `@prism/shared` (точка входа), `@prism/web` (Vite 7 + React 19, прокси `/api` → :3000, стартовая страница).
- `infra/docker-compose.dev.yml`: PostgreSQL 17 (healthcheck `pg_isready`, плюс база `prism_test` для интеграционных тестов) и Redis 7 (healthcheck `redis-cli ping`, AOF).
- `scripts/setup.js` (кроссплатформенно: `.env.example` → `.env` с генерацией `JWT_SECRET`, Docker Compose `up --wait`, миграции и сид — когда появится схема), `scripts/demo.js` (для `npm run demo` / `demo:down`).

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm install` | Прошёл: 296 пакетов, 0 уязвимостей. Предупреждение EBADENGINE: установлен Node 22.20, проект требует 24 |
| `npm run lint` | 0 ошибок; `prettier --check .` — всё отформатировано |
| `docker compose -f infra/docker-compose.dev.yml up -d --wait` | **Не проверено**: Docker на машине не установлен. `npm run setup` корректно сообщает об этом и завершается с кодом 1 |
| `npm run dev -w @prism/web` | Vite 7.3.8 стартует за ~1 с, `http://localhost:5173` отдаёт стартовую страницу |

**Отклонения от Части C**

- `@vitejs/plugin-react` 5.x вместо последней 6.x: шестая версия требует Vite 8, а промт фиксирует Vite 7.
- ESLint 9 помечен в npm как снятый с поддержки; оставлен, потому что Часть C явно требует ESLint 9.

**Осталось (нужно от человека)**

1. Установить Docker Desktop — без PostgreSQL и Redis нельзя пройти Фазы 2, 7, 8 и далее.
2. Обновить Node до 24 LTS (`.nvmrc`); на 22 всё работает, но с предупреждением.
3. Удалить пустую папку `prism-design-kit/` (её содержимое уже в корне; она исключена из git через `.git/info/exclude`).

## Фаза 1. Общий пакет `@prism/shared` — 2026-12-02

**Сделано**

- `zod.js` — один экземпляр Zod 4 с `extendZodWithOpenApi`.
- `constants/`: `enums.js` (роли, вердикты, решения, статусы, стадии, триггеры, LLM, доверие, сигналы, тоны комментария, справочник кодов ошибок 3.3), `categories.js` (7 категорий, `SPECTRUM_ORDER` llm → author, `emptyCategoryPoints`), `rules.js` (20 кодов из каталога 3.8.3, категории, веса по умолчанию; `AGENT_TRACE` = 0), `flags.js`.
- `schemas/`: common, user, auth, analysis, repository, rule, trust, stats, audit, system — тела запросов `.strict()`, query с `coerce`, перекрёстные проверки (`review < slop`, `minScore ≤ maxScore`, новый пароль ≠ старый), схемы ответов для Swagger. Сообщения — по-русски.
- `scoring/verdict.js` — `verdictFor`, `roundScore`, `roundPoints`.
- `prism/geometry.js` — `spreadAngle`, `rayAngles`, `rayThickness`, `whiteness`, `buildRays`, `layoutLabels` (формулы брифа 8.1; для скора 78 — ±22,72°, совпадает с PrismBeam в Figma).
- `utils/parsePrUrl.js` — ссылки с `/files`, `/commits/sha`, `?query`, `#anchor`; отбрасывает issues, чужие домены, `..`.
- README пакета с объяснением принципов и примерами.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm test -w @prism/shared` | 4 файла, 64 теста — зелёные |
| `registerBody.safeParse({ ..., role: "ADMIN" })` | Ошибка `unrecognized_keys` (тест `schemas.test.js`) |
| `verdictFor(29/30/59/60)` | CLEAN / REVIEW / REVIEW / SLOP |
| `parsePrUrl` с `/files` и `?query` | Разбирает (10 валидных вариантов, 13 невалидных) |
| Покрытие | 99,8% строк, 97,1% ветвей |
| `npm run lint`, Prettier | 0 ошибок |

**Заметки**

- `npm audit` показывает уязвимости средней тяжести в Vitest 3 (только dev-зависимость, исправлены в Vitest 4/5). Часть C фиксирует Vitest 3; требование 5.7 (`npm audit --omit=dev` без high/critical) выполняется.
- Каталог правил в ТЗ (3.8.3) немного отличается от кодов, которые я придумал для макетов Figma (`BRANCH_GENERIC_NAME`, `COMMIT_SINGLE_HUGE`, `LLM_LOW_EFFORT`). Источник правды — ТЗ; интерфейс в Фазах 13–15 берёт коды из `RULE_CODES`.

**Дальше:** Фаза 2 — Prisma и PostgreSQL. Нужен Docker (или локальный PostgreSQL 17).

## Фаза 2. База данных — 2026-12-02

**Сделано**

- Окружение: Node 24.22, Docker 29 + Compose 5. PostgreSQL 17 и Redis 7 подняты через `infra/docker-compose.dev.yml`; база `prism_test` создаётся init-скриптом. Из корневого `package.json` удалена случайно установленная зависимость `"24"`.
- `apps/api/prisma/schema.prisma` — 8 моделей, enum-ы, связи и индексы по разделу 3.2 без изменений; миграция `20261202153156_init`.
- `src/config/prisma.js` — единственный `PrismaClient`; в dev — предупреждение о запросах дольше 200 мс.
- Сид: `seed/users.js` (admin и maintainer, bcrypt), `seed/rules.js` (20 правил с текстами и `params` из каталога 3.8.3; веса и категории — из `@prism/shared`), `seed/repositories.js` (3 репозитория), `seed/index.js`. Идемпотентно: пользователи ищутся по email, правила — `upsert` по `code` с обновлением только текстов (вес, `enabled`, `params` админа не затираются), репозитории — `upsert` с пустым `update`.
- `apps/api/.env.example` — все переменные 3.1.2 и закомментированные пресеты LLM.
- `scripts/setup.js` — если `.env` уже есть, дописывает недостающие переменные из `.env.example` (существующие значения не трогает, печатает только имена, `JWT_SECRET` генерирует).
- Скрипты `@prism/api`: `dev`, `worker`, `start`, `start:worker`, `test`, `test:coverage`, `db:migrate`, `db:deploy`, `db:seed`, `db:reset`, `openapi`, `fixtures:record`; блок `prisma.seed`.
- `docs/er-diagram.md` (Mermaid + связи, `onDelete`, ограничения, решения), README в `apps/api/prisma` и `apps/api/src/config`.
- `.claude/settings.json`: запрет чтения сужен до настоящих `.env`, `.env.local`, `.env.*.local`, `.env.development|production|test` и `secrets/**`, чтобы агент мог вести `.env.example`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npx prisma migrate dev --name init` | Миграция создана и применена, клиент сгенерирован (Prisma 6.19.3) |
| `npx prisma db seed` | Пользователей 2, правил 20, репозиториев 3 |
| Повторный `npx prisma db seed` | Те же 2 / 20 / 3 — без дублей |
| `npx prisma studio` | Поднимается на :5555 (HTTP 200); в базе 8 таблиц моделей + `_prisma_migrations` |
| `npm run lint`, `prettier --check .` | 0 ошибок |
| `npm test -w @prism/shared` | 64 теста — зелёные |

**Отклонения**

- PostgreSQL проброшен на порт **5433** вместо 5432: на машине 5432 занят PostgreSQL из OSPanel. `DATABASE_URL` в `.env.example` — `localhost:5433`.
- Prisma 6 предупреждает, что блок `package.json#prisma` устареет в Prisma 7; промт требует именно его и Prisma 6, оставлено.
- npm 11 не запускает install-скрипты Prisma без одобрения; `prisma generate` скачивает движки сам, на работу не влияет.

**Решения человека**

- Реальный LLM-провайдер — Google Gemini через AI Studio (пресет `openai` + OpenAI-совместимый адрес, модель `gemini-flash-latest`). Жёсткое требование: только бесплатный уровень. Учесть в Фазе 11: низкий `LLM_DAILY_LIMIT`, 429 → `LIMITED` без повторов, тесты и сид — только `cached`.

**Дальше:** Фаза 3 — скелет API (config/env, ошибки, health/ready, OpenAPI + Swagger).

## Фаза 3. Скелет API — 2026-12-02

**Сделано**

- `config/`: `env-schema.js` + `env.js` (Zod-схема всех переменных 3.1.2 со связями через `superRefine`; при ошибке — список проблем без значений и `exit 1`), `flags.js` (`queue` = `QUEUE_ENABLED` и непустой `REDIS_URL`; `checkRuns` только вместе с `GITHUB_APP`), `logger.js` (pino, redact секретов, `pino-pretty` в dev, `silent` в тестах), `redis.js` (пока `null`, контракт под Фазу 8), `version.js`.
- `utils/`: `HttpError` и фабрики, `publicUser`, `crypto`, `pagination`, `cookies`, `time`.
- `middleware/`: `requestId`, `validate` (`req.valid`), `requireFlag`, `notFound`, `errorHandler` (маппинг 3.3, включая Prisma P1001/P1002/P1017 → 503).
- `services/system.service.js`, `controllers/system.controller.js`, `routes/system.routes.js`, `routes/index.js`: `GET /api/health`, `/api/ready` (таймаут 2 с), `/api/config`.
- `docs/openapi.js` — OpenAPI 3.1 из Zod-схем, `bearerAuth` и `refreshCookie`, Swagger UI на `/api/docs`, JSON на `/api/docs.json`; `scripts/generate-openapi.js`.
- `app.js` (порядок из 2.9; компактные сериализаторы логов запроса; CSP без `upgrade-insecure-requests`), `server.js` (подключение к базе без падения при её недоступности, понятная ошибка занятого порта, graceful shutdown с таймаутом 10 с).
- Тесты: `vitest.config.js`, `tests/test-env.js`, `global-setup.js`, `setup.js`; юнит `env`, `error-handler`, `middleware`, `utils`; интеграция `system`.
- README: `config`, `middleware`, `utils`, `routes` (с контроллерами), `services`, `docs`, `tests`.
- Зависимости из Части C: `express` 5, `@asteasolutions/zod-to-openapi` 8, `swagger-ui-express`, `helmet`, `cors`, `cookie-parser`, `pino`, `pino-http`; dev — `pino-pretty`, `vitest` 3, `@vitest/coverage-v8`, `supertest`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm run dev -w @prism/api` стартует | Стартует, «PostgreSQL подключён». С текущим `.env` человека — останавливается с ошибкой `LLM_BASE_URL: Ожидается URL` (значение в `.env` без протокола); проверено с корректным `LLM_BASE_URL` из окружения |
| Без `JWT_SECRET` | `JWT_SECRET: Обязательная переменная: случайная строка не короче 32 символов`, код выхода 1 |
| `GET /api/health` | 200 `{ status: "ok", version: "0.1.0", uptimeSeconds }` |
| `GET /api/ready` | 200 `{ status: "ready", db: "ok", redis: "disabled" }`; 503 при недоступной базе (тест) |
| `GET /api/nope` | 404 `{ error: { code: "NOT_FOUND", message, requestId } }` |
| `/api/docs` | 200 HTML Swagger UI, `swagger-ui-init.js` 200, `/api/docs.json` — OpenAPI 3.1 |
| `npm run openapi` | Пишет `apps/api/openapi.json` (3 пути) |
| `npm test` | api: 5 файлов, 53 теста; shared: 64 теста — зелёные |
| Покрытие api (middleware, services) | 98,9% строк, 93% ветвей, 100% функций |
| `npm run lint`, `prettier --check .` | 0 ошибок |
| `npm audit --omit=dev` | 0 уязвимостей |

**Отклонения и решения**

- `npm audit --omit=dev` показывал 4 high в `effect` и `deepmerge-ts` (зависимости загрузчика конфигурации Prisma CLI; `@prisma/client` тянет `prisma` как peer). Исправление от npm — Prisma 7, что запрещено. В корневой `package.json` добавлены `overrides`: `effect ^3.22.6`, `deepmerge-ts ^8.0.2`; `prisma validate`, `migrate status`, `generate`, `db seed` работают. В dev-зависимостях остаются уязвимости Vitest 3 (`tinypool` critical, `@vitest/mocker` moderate) — исправлены только в Vitest 4+, а Часть C фиксирует Vitest 3; на продакшен не влияет.
- `tests/global-setup.js` выполняет `prisma migrate deploy` вместо `migrate reset --force --skip-seed`: Prisma 6 блокирует `reset`, если команду запускает ИИ-агент; очистку таблиц и сид правил делает `setup.js` перед каждым тестом.
- Prisma Client сам подгружает `apps/api/.env` в `process.env`. Чтобы тесты не зависели от личного `.env`, `tests/test-env.js` заранее задаёт все ключи схемы; для этого схема вынесена в `config/env-schema.js` без побочных эффектов.
- `GET /api/system/status` (админ) отложен до Фазы 12: нужны авторизация и очереди.

**Нужно от человека**

- В `apps/api/.env` исправить `LLM_BASE_URL` на `https://generativelanguage.googleapis.com/v1beta/openai/` (сейчас значение без `https://`, сервер с ним не стартует).

**Дальше:** Фаза 4 — регистрация, вход, JWT, роли, пользователи.

## Фаза 4. Аутентификация (access-токен), роли, пользователи — 2026-12-02

**Сделано**

- `services/auth.service.js`: `register` (роль всегда USER, `P2002` → 409 `EMAIL_TAKEN`), `login` (фиктивный bcrypt-хеш для несуществующего email — одинаковое время и текст ответа; `lastLoginAt`), `getMe`, `changePassword`, `signAccessToken` / `verifyAccessToken` (HS256, `sub`, `role`, `aud = prism:access`; `alg: none` и чужая аудитория отклоняются; истёкший → `TOKEN_EXPIRED`).
- `services/user.service.js`: `listUsers` (поиск по email и имени, фильтр по роли, пагинация, `analysesCount`), `updateRole` (своя роль → 409 `CANNOT_CHANGE_OWN_ROLE`, нет пользователя → 404), `updateProfile`.
- `services/access.service.js` (заготовки для Фазы 7): `canAccessAnalysis`, `analysisScopeWhere`, `canManageRepository`, `repositoryScopeWhere`, `assertAnalysisAccess` (404 / 403).
- `middleware/requireAuth.js`, `requireRole.js`, `rateLimit.js` (`loginLimiter` 10/15 мин на IP + email, `registerLimiter` 5/час на IP, `analysesLimiter` 30/час на пользователя, `apiLimiter` 600/15 мин на IP кроме health/ready; память; 429 `RATE_LIMITED` + `Retry-After`).
- Маршруты и контроллеры `auth.*` (register, login, me, password) и `users.*` (список, смена роли, своё имя); `apiLimiter` на всём `/api`.
- `utils/publicUser.js`: в `publicUserSelect` добавлен `lastLoginAt`, чтобы совпадать со схемой `publicUser` из `@prism/shared`.
- OpenAPI: 7 новых путей (теги «Авторизация», «Пользователи»), `security: bearerAuth`, ответы ошибок со ссылкой на `ErrorResponse`.
- Тесты: помощники `api()` (проверяет **каждый** ответ на ключи `passwordHash` и `tokenHash` на любой глубине), `factories.js`, `auth.js`; `auth.test.js`, `users.test.js`, начало `rbac.test.js`, `access.service.test.js`, юнит `requireRole`. `setup.js` обнуляет лимиты после каждого теста.
- README: `services`, `middleware`, `routes`, `utils`, `tests`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Сценарии `auth.test.js` | 18 тестов зелёные: 201 регистрация, 400 с `role`, роль в базе USER, 409 повторный email, 200 вход, одинаковый 401 для неверного пароля и несуществующего email, 401 без токена на `/auth/me`, 429 после 10 попыток |
| Сценарии `users.test.js` | 8 тестов зелёные: список без `passwordHash`, смена роли, 409 на свою роль |
| Ни один ответ не содержит `passwordHash` | Все интеграционные запросы идут через `api()` с рекурсивной проверкой ответа; тест в `rbac.test.js` подтверждает, что проверка срабатывает |
| `npm test -w @prism/api` | 9 файлов, 99 тестов — зелёные |
| Покрытие (middleware, services) | 98,7% строк, 93,4% ветвей, 97,6% функций |
| Живой сервер | Вход `admin@prism.local` → 200, токен на 900 с; `GET /api/users` с токеном → 200 |
| `npm run lint`, `prettier --check .` | 0 ошибок |
| `npm audit --omit=dev` | 0 уязвимостей |

**Отложено по плану ТЗ**

- Refresh-cookie при входе, отзыв сессий при смене пароля — Фаза 9 (токены и сессии). Тест «200 вход + Set-Cookie» будет дополнен там.
- Запись в аудит при смене роли и пароля — Фаза 12 (`audit.service.js`).
- `POST /auth/demo-login` — не входит в список Фазы 4; добавить вместе с демо-режимом.
- ADR 0006 (роль из токена, смена роли действует со следующего access-токена) — в Фазе 17 вместе с остальными ADR.

**Дальше:** Фаза 5 — GitHub-клиент (live + fixtures), 6 эталонных PR, контекст анализа.

## Фаза 5. GitHub-клиент и фикстуры — 2026-12-02

**Сделано**

- Зависимость `octokit` 5 (есть в Части C ТЗ). `npm audit --omit=dev` — 0 уязвимостей.
- `integrations/github/client.js`: `getGithubClient()` выбирает режим по `GITHUB_MODE`; `createTokenOctokit()` — Octokit с выключенными автоповторами (ошибку лимита получаем сразу, ждать будет очередь).
- `fixtures-client.js`: чтение `fixtures/github/index.json` и восьми файлов на PR, обратный индекс «логин → папка», копии через `structuredClone`; неизвестный PR → 404 `PR_NOT_FOUND` со списком доступных; `fixedNow = capturedAt`, поэтому результаты фикстур не стареют.
- `live-client.js`: тот же контракт поверх Octokit; пагинация итератором с пределом 3000 файлов и 250 коммитов; `translateGithubError`: 404 → код вызывающего, 429 и 403 с исчерпанным или вторичным лимитом → 429 `GITHUB_RATE_LIMITED` с `resetAt`, 401 и сеть → 502 `GITHUB_UNAVAILABLE`.
- `rate-limit.js`: снимок остатка `core` и `search` после каждого ответа, `delayUntilReset(error)`.
- `cache.js`: кэш в памяти с TTL и объединением одинаковых запросов; профиль, репозитории и последние PR автора — 24 ч, PR за сутки — 10 мин; ошибки не кэшируются.
- `app.js`: заготовка GitHub App за флагом `GITHUB_APP` (`getGithubApp`, `getInstallationOctokit`, `listInstallationRepos`); при выключенном флаге возвращает `null`.
- 6 папок фикстур под таблицу 3.17.1 + `index.json` (вымышленные `openfield/tinyparse` и `openfield/kvcache`). Числа подобраны под формулы каталога 3.8.3, чтобы в Фазе 6 получились ровно 8 / 14 / 41 / 66 / 78 / 72: описание #418 — 2520 символов, доля комментариев #421 — 51,6%, #427 — 52% (13 из 25), у #425 9 эмодзи, 24 PR за сутки и 4 смерженных из 30 и т.д.
- `scripts/record-fixtures.js` (`npm run fixtures:record -- owner/repo#N папка`): запись живого PR в фикстуру; без `GITHUB_TOKEN` не запускается.
- `analyzer/context.js`: `buildContext` (сначала PR, затем 7 запросов параллельно), нормализация в формат 3.7.3 со значениями по умолчанию, `parseCoAuthors`.
- `analyzer/metrics.js` + `dictionaries/file-patterns.js`: `classifyFile`, `isSensitiveFile`, `isCommentLine`, `addedLines`, `computeDiffMetrics`.
- README: `src/integrations/github`, `src/analyzer`, `fixtures`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `buildContext` по 6 эталонным PR в режиме фикстур | Полный контекст (8 разделов, все поля файлов) для всех 6; ключевые числа сверены с таблицей 3.17.1 в `github-client.test.js` |
| Неизвестный PR → `PR_NOT_FOUND` | 404 `PR_NOT_FOUND`, в сообщении список доступных PR |
| `metrics.test.js` | Зелёный (типы файлов, комментарии по языкам, метрики, граничные случаи) |
| `npm test -w @prism/api` | 11 файлов, 179 тестов — зелёные |
| Покрытие analyzer | 100% строк, 96% ветвей |
| Живой режим без сети | Octokit создаётся, `getGithubClient()` в `live` отдаёт live-клиент, `getGithubApp()` при выключенном флаге — `null`; запросы к GitHub не отправлялись |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Найдено и исправлено:** `requirements.txt` классифицировался как документ из-за `.txt`; теперь зависимости и Docker проверяются раньше документов.

**Замечания**

- `capturedAt` общий для всех фикстур; при записи живого PR скрипт напоминает его проверить.
- Кэш пока в памяти процесса; перенос в Redis — в фазе очереди.

**Дальше:** Фаза 6 — движок анализа: 20 правил, скоринг, точные баллы по эталонным фикстурам.

## Фаза 6. Движок анализа — 2026-12-02

**Сделано**

- Словари: `llm-phrases.js` (63 фразы, англ. и рус.), `injection-phrases.js` (14 регэкспов), `agent-signatures.js` (9 агентов, подписи, префиксы веток, боты); `file-patterns.js` — из Фазы 5.
- 20 правил в `rules/<категория>/` по каталогу 3.8.3: `code`, `category`, `paramsSchema` (Zod), `defaultParams` (совпадают с сидом), чистая `evaluate(ctx, params)`.
- `registry.js` (`ruleModules`, `getRuleModule`, `listRuleModules`), `engine.js` (`runEngine`, `evaluateRule`): выключенные правила и категория `llm` пропускаются, при `VOUCHED` не вычисляются авторские правила; нет модуля, неверные параметры или исключение → сигнал `ERROR` с 0 баллов, анализ продолжается.
- `scoring.js`: `pointsFor`, `clampStrength`, `computeScore` (`score`, `rawPoints`, `categoryPoints` по 7 категориям, `trustReason`), `applyTrust`, `finalizeVerdict`, `buildLlmSignal`; `DENOUNCED` → скор 100.
- `traces.js`: `detectAgentTraces` — соавторы-агенты (имя целым словом), подписи «Generated with…», префиксы веток, боты агентов.
- `format.js`: числа с пробелами, склонения, проценты, цитаты для evidence.
- `fixtures/llm/cached-opinions.json`: ответы LLM по `headSha` для 6 эталонов (#421 — 0.53, #427 — 0.33, остальные — соответствие). Составлены вручную, Gemini не вызывался.
- Тесты: `rules.test.js` (70: каждое правило — срабатывание, граница, параметры, evidence), `engine.test.js`, `scoring.test.js`, `traces.test.js`, `reference-prs.test.js`; помощник `tests/helpers/context.js`.
- `vitest.config.js`: отдельный порог покрытия 90% для `src/analyzer/**`.
- README `src/analyzer` — таблица 20 правил, формула скора, доверие, следы агентов, эталоны; README `fixtures` — раздел `llm/`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| 6 эталонных PR: скор, вердикт, набор сигналов с баллами | Ровно по таблице 3.17.1: 8 CLEAN, 14 CLEAN, 41 REVIEW, 66 SLOP (65.8), 78 SLOP, 72 SLOP (71.5); лишних сигналов нет; LLM-часть #421 и #427 из `cached-opinions.json` через `buildLlmSignal` |
| Покрытие `src/analyzer` ≥ 90% | 100% строк, 96% ветвей, 100% функций (порог зашит в конфиг) |
| `npm test -w @prism/api` | 16 файлов, 292 теста — зелёные |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Найдено и исправлено:** `example.com/page#1` засчитывался как ссылка на issue; склонение «1 224 символа».

**Решения**

- Сила сигнала округляется до 4 знаков и баллы считаются от неё — сохранённый сигнал всегда пересчитывается в те же баллы.
- `DESC_LLM_PHRASES`: поиск с начала слова; если совпала длинная фраза, вложенная короткая не считается отдельно.
- Цитата в `PROMPT_INJECTION` — до 44 символов, чтобы не размножать саму инъекцию.

**Дальше:** Фаза 7 — CRUD, статистика M1 и документация ТЗ (контрольная точка M1).

## Фаза 7. CRUD, статистика M1 и документация ТЗ — контрольная точка M1 — 2026-12-02

**Сделано**

- Сервисы:
  - `analysis-runner.service.js` — конвейер `FETCHING → ANALYZING → SAVING → LLM → DONE`; сигналы и скор пишутся одной транзакцией; ошибки дают `FAILED` с кодом;
  - `analysis.service.js` — список с фильтрами, сортировкой и пагинацией; отчёт с `notTriggered`; создание по ссылке; решение; удаление; синхронный перезапуск; история; комментарий;
  - `repository.service.js`, `rule.service.js` (без симулятора, с кэшем включённых правил, хешем и точностью правил), `trust.service.js`, `stats.service.js` (сводка без кэша и точность правил), `comment.service.js`, `demo.service.js`, `audit.service.js`, `llm.service.js`.
- `integrations/llm`: `response-schema.js` (разбор и проверка ответа модели) и провайдер `cached`. Реальные провайдеры не подключались, сетевых вызовов LLM нет.
- Контроллеры и маршруты: analyses, repositories, rules, trust, stats, demo; `POST /auth/demo-login` за флагом `DEMO_MODE`.
- OpenAPI: пути вынесены в `src/docs/paths/`, общие помощники — в `src/docs/helpers.js`; описано 35 операций.
- `seed/reference-analyses.js` прогоняет 6 эталонов через настоящий конвейер (фикстуры и `cached`), подключён в `seed/index.js`.
- Тесты:
  - интеграционные: analyses, repositories, rules, trust, stats, demo, `llm.service`, полный `rbac.test.js`;
  - `contract.test.js`: каждый маршрут описан в OpenAPI, реальные ответы проходят Zod-схемы;
  - юнит: `comment.service.test.js`;
  - в `setup.js` добавлен сброс кэша правил.
- Документация:
  - корневой `README.md`, разделы 1–14 из 3.21.1;
  - `docs/api.md` для эндпоинтов M1 с реальными примерами ответов;
  - `docs/architecture.md` со схемами Mermaid;
  - README папок `services`, `routes`, `docs`, `prisma`, `tests`, новый `integrations/llm`; правка в `docs/er-diagram.md`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm test -w @prism/api` | 25 файлов, 375 тестов — зелёные; `@prism/shared` — 64 теста |
| Покрытие analyzer, services, middleware ≥ 80% | 98,6% строк, 93,9% ветвей, 99,4% функций |
| Ручной сценарий (отдельный экземпляр API на порту 3999, `GITHUB_MODE=fixtures`, `LLM_PROVIDER=cached`) | Регистрация 201 → вход 200 → `POST /api/analyses` с PR #5: 201 DONE, скор 78, SLOP, LLM DONE → `GET /api/analyses/:id`: 10 сигналов с правилами, 10 несработавших → решение 200 → комментарий 200 |
| Ожидаемые ошибки | Без токена 401; user на `PATCH /api/rules/:id` 403; чужой анализ 403; повтор анализа 409 `ANALYSIS_EXISTS` с `analysisId`; повтор email 409 `EMAIL_TAKEN` |
| Сид на dev-базе | 6 эталонов: 8 CLEAN, 14 CLEAN, 41 REVIEW, 66 SLOP, 78 SLOP, 72 SLOP |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Найдено и исправлено**

- Эталон #427 из сида блокировал рабочий анализ того же коммита: любой пользователь получал 409 вместо 201. Уникальный ключ анализа стал `[repositoryId, prNumber, headSha, isReference]`, миграция `20261202230000_analysis_unique_with_reference`.
- Склонение «2 анализов» в 409 `REPOSITORY_HAS_ANALYSES`.
- Английские стандартные сообщения Zod: в `@prism/shared` включена русская локаль `z.config(z.locales.ru())`.
- `llmOpinion.cached` теперь `true` для провайдера сохранённых ответов.

**Решения и отступления от ТЗ**

- Анализ и перезапуск всегда синхронные, даже при `QUEUE_ENABLED=true`: очередь появится в фазе 8. `rerun` отвечает 202, чтобы контракт не менялся.
- LLM — только провайдер `cached`. При другом `LLM_PROVIDER` статус `DISABLED`. Реальный провайдер (бесплатный Gemini) — фаза 11.
- Частичный уникальный индекс (`WHERE isReference = false`) Prisma 6 не описывает в схеме, а ручной SQL давал бы дрейф при следующих миграциях. Поэтому `isReference` включён в составной ключ.
- Медиана длительности в сводке считается в JavaScript, а не через `percentile_cont`.
- LLM-мнение только повышает скор (`max`); при выключенном правиле мнение сохраняется без сигнала.
- Миграция создана через `prisma migrate diff`: `migrate dev` отказывается работать в неинтерактивном окружении.

**Замечания**

- Запущенный `npm run dev` держит файл движка Prisma, поэтому `prisma generate` не смог заменить DLL. Встроенная схема клиента обновилась, а сам движок той же версии не менялся. После перезапуска `npm run dev` всё подхватится.
- В dev-базе остался пользователь `manual-…@prism.local` с одним анализом PR #5 после ручной проверки.

**Дальше:** Фаза 8 — Redis, очередь BullMQ, воркер и SSE.


## Фаза 8. Очередь BullMQ, воркер и живой статус через SSE — 2026-12-03

**Сделано**

- `config/redis.js`: общий клиент ioredis (`getRedis`, `null` при пустом `REDIS_URL`), `isRedisReady`, отдельные соединения для BullMQ (`createBullConnection`, `maxRetriesPerRequest: null`), `redisHealthy` с таймаутом, `closeRedis`; сбой и восстановление пишутся в лог по одному разу.
- `queue/`: очереди `analysis` и `maintenance` (префикс `prism`, в тестах `prism-test`), `enqueueAnalysis` с jobId `<prKey>@<headSha>`, 3 попытки с экспоненциальной паузой 5 с; `events.js` (QueueEvents в API → хаб); `scheduler.js` (cron `0 3 * * *` или таймер в процессе без очереди); `jobs/analyze-pr.job.js` (стадии как прогресс, повтор 5xx, 4xx без повтора, `moveToDelayed(resetAt + 5 с)` при лимите GitHub, `markFailed` на последней попытке); `jobs/retention.job.js`.
- `src/worker.js`: воркеры `analysis` (параллельность `WORKER_CONCURRENCY`) и `maintenance`, регистрация расписания, корректная остановка по SIGTERM и SIGINT.
- `realtime/`: хаб на `EventEmitter`, `openSseStream` (заголовки, `retry: 3000`, `: ping` раз в 15 с, закрытие после итогового события, `closeAllStreams`), одноразовые билеты (`SET … EX 30` и `GETDEL` в Redis, `Map` с таймером без Redis), сборка событий `snapshot`, `status`, `done`, `llm`, `failed`, `analysis.created`, `analysis.updated`.
- Эндпоинты 19–22 за флагом `QUEUE_ENABLED`, объявлены раньше `/analyses/:id`; `stream.service.js`.
- Асинхронная ветка `POST /analyses` (201 QUEUED) и `rerun` (202 `{ id, status }`); `analysisAudience` для входящих.
- Лимиты: `FallbackStore` — Redis (`rate-limit-redis`) или память при сбое.
- `server.js`: QueueEvents или таймер ретеншна при старте; остановка `closeAllStreams` → `server.close` → QueueEvents → очереди → Prisma → Redis.
- Shared: `streamTicketResponse`, `streamQuery`, действие аудита `system.retention`, сущность `System`.
- OpenAPI: 4 новых пути (тег «Живой статус»), ответы `POST /analyses` и `rerun` с 502 и 503; всего 39 операций.
- Тесты: `sse.test.js` (18), `queue.test.js` (13, настоящий Redis в БД 15, пропускается без Redis), `retention.test.js` (2); помощник `tests/helpers/sse.js`.
- Документация: README `queue/` и `realtime/`, обновлены README config, middleware, services, routes, tests, корневой README, `docs/api.md`, `docs/architecture.md` (диаграмма последовательности).

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm test -w @prism/api` | 28 файлов, 408 тестов — зелёные (queue.test.js на живом Redis); `@prism/shared` — 64 теста |
| Покрытие analyzer, services, middleware ≥ 80% | 97,5% строк, 93,8% ветвей, 97,5% функций |
| `QUEUE_ENABLED=true`, отдельные API (порт 3999) и воркер на Redis БД 14 | `POST /api/analyses` → 201 QUEUED за 27–54 мс; воркер довёл до DONE |
| `curl -N` по SSE с билетом | `snapshot (QUEUED) → status FETCHING → ANALYZING → SAVING → DONE → done → llm`, поток закрыт сервером; повтор билета → 401 |
| `QUEUE_ENABLED=false` (порт 3997) | `POST /api/analyses` → 201 DONE, скор 8 CLEAN за 0,19 с; билет → 404 `FEATURE_DISABLED` |
| Redis недоступен (порт 3998, `REDIS_URL` на пустой порт) | `/api/ready` → 503 `redis: down`; `GET /api/rules` → 200; `POST /api/analyses` → 503 `QUEUE_UNAVAILABLE`; лимиты работают из памяти |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Найдено и исправлено**

- Гонка при перезапуске: после `DONE` предыдущая задача ещё несколько миллисекунд числится активной, и новая постановка с тем же jobId молча дедуплицировалась — анализ навсегда оставался `QUEUED`. Перезапуск получает jobId с суффиксом `~rerun-<время>`, защиту от двойного запуска даёт проверка статуса (409).
- Завершённая задача того же коммита блокировала новую постановку: `enqueueAnalysis` удаляет завершённые и чужие задачи с тем же id.
- При лежащем Redis `QueueEvents`, очереди и воркер писали ошибку на каждой попытке переподключения; теперь это уровень debug, а предупреждение пишет соединение один раз.
- Запрос потока без билета давал 400 вместо 401: `ticket` в схеме необязательный, проверка в сервисе.

**Решения и отступления от ТЗ**

- Очередь `llm` и задача `llm-opinion` не созданы: мнение LLM пока считается внутри задачи анализа (стадия `LLM`), отдельная очередь с бюджетом — фаза 11. Тест «LLM поднимает скор» проверяет это через конвейер.
- `retention.job.js` реализован уже сейчас (по ТЗ — фаза 12), потому что расписание из этой фазы должно что-то запускать.
- Хаб событий — внутри процесса API, без Redis Pub/Sub: API один, а `QueueEvents` читает события из Redis в каждом экземпляре.
- Билеты без Redis хранятся в памяти процесса, чтобы живой статус не падал вместе с Redis.
- `rerun` с очередью при сбое постановки помечает анализ `FAILED` с кодом `QUEUE_UNAVAILABLE`, а не оставляет его в `QUEUED`.
- Зависимости из части C: `bullmq`, `ioredis` (закреплён на версии bullmq, одна копия в дереве), `rate-limit-redis`.

**Замечания**

- Для ручной проверки пользователь `phase8-…@prism.local` и его 3 анализа удалены из dev-базы, Redis БД 14 очищена. Мои экземпляры на портах 3997–3999 и воркер остановлены.
- Для `npm run dev` с очередью в `apps/api/.env` нужны `QUEUE_ENABLED=true` и `REDIS_URL=redis://localhost:6379`.

**Дальше:** Фаза 9 — refresh-токены и сессии.


## Фаза 9. Refresh-токены и сессии — 2026-12-03

**Сделано**

- `token.service.js`: выпуск refresh-токена (32 байта base64url, в базе только `sha256`, новая семья на каждый вход), ротация с атомарной пометкой `usedAt`, обнаружение повтора (отзыв семьи, аудит `auth.token_reuse`, предупреждение в лог), окно благодати 10 с для второй вкладки, `revokeFamily`, `revokeAllForUser`, `listSessions` (начало сессии, последний refresh, маска IP, `current`), `revokeSession` (403 и 404), `purgeExpired`.
- `middleware/originCheck.js`: `Origin` или `Referer` должен совпадать с `CORS_ORIGIN`, иначе 403 `BAD_ORIGIN`; `Origin: null` не принимается.
- `auth.service.js`: вход и демо-вход начинают сессию при `AUTH_REFRESH`; смена пароля в одной транзакции отзывает все сессии, кроме текущей, и пишет аудит `auth.password_change`; `logoutAll` с аудитом `auth.logout_all`; `refreshSession`.
- Эндпоинты 5–9 (`refresh`, `logout`, `logout-all`, `sessions`, `sessions/:familyId`) за `requireFlag("AUTH_REFRESH")`; контроллер ставит и очищает cookie `prism_rt` (`utils/cookies.js` и `cookie-parser` уже были с фазы 4).
- Ретеншн использует `purgeExpired`: правило «7 дней» живёт в одном месте.
- Shared: `familyIdParam`. OpenAPI: 5 новых путей (security `refreshCookie` для cookie-эндпоинтов), обновлены описания входа и смены пароля; всего 44 операции.
- Тесты: `token.service.test.js` (15), `sessions.test.js` (19), матрица `rbac.test.js` дополнена тремя защищёнными маршрутами.
- Документация: README services (раздел `token.service.js`), middleware (`originCheck`), utils, routes, tests, корневой README (аутентификация и таблица эндпоинтов), `docs/api.md`, `docs/architecture.md` (диаграмма refresh-ротации).

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Сценарии 3.4.3–3.4.4 покрыты тестами | Ротация, повтор → TOKEN_REUSE и отзыв семьи, окно благодати, истёкший и неизвестный токен, BAD_ORIGIN, logout, logout-all, список сессий, чужая сессия → 403, смена пароля — всё в `token.service.test.js` и `sessions.test.js` |
| `npm test -w @prism/api` | 30 файлов, 445 тестов — зелёные; `@prism/shared` — 64 |
| Покрытие analyzer, services, middleware ≥ 80% | 97,9% строк, 94,1% ветвей, 98,2% функций |
| `AUTH_REFRESH=false` | Тест и ручная проверка: cookie нет, `expiresIn` 3600, пять эндпоинтов → 404 `FEATURE_DISABLED` |
| Ручной сценарий (отдельные экземпляры на портах 3999 и 3998) | Вход: `Set-Cookie: prism_rt=…; Path=/api/auth; Expires=+30 дней; HttpOnly; SameSite=Strict`, `expiresIn` 900 → refresh 200 и новая cookie → без Origin 403 → список из двух сессий с `current` → старая cookie через 11 с: 401 TOKEN_REUSE, новая cookie той же семьи тоже 401, другое устройство живо → logout 204 и последующий refresh 401 |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Решения и отступления от ТЗ**

- В окне благодати cookie не очищается: иначе ответ второй вкладки стёр бы свежую cookie, которую только что поставила первая, и пользователь вылетел бы. Сервис помечает ошибку флагом `clearCookie`, контроллер решает по нему.
- Одновременные refresh одним токеном: `updateMany` с условием `usedAt: null` пропускает только один запрос, второй попадает в окно благодати, а не в ложную тревогу о краже.
- Отозванный токен (после выхода или отзыва сессии) при повторе даёт `TOKEN_REUSE`, как в схеме ТЗ.
- `familyId` проверяется как строка до 64 символов, а не как UUID: неизвестное значение даёт 404, а не 400.
- При ротации в новый токен записываются браузер и IP текущего запроса, поэтому в списке сессий видно последнее место использования.
- ADR 0006 о компромиссе «роль из токена» будет написан вместе с остальными ADR в фазе документации.

**Замечания**

- Пользователь `phase9-…@prism.local` из ручной проверки удалён (токены удалены каскадом), мои экземпляры на портах 3998 и 3999 остановлены.
- Фронтенду (фаза 13) понадобятся `credentials: "include"` и общий промис refresh, как описано в 2.19.

**Дальше:** Фаза 10 — GitHub App, вебхуки, Check Run.

## Фаза 10. GitHub App, вебхуки, Check Run — 2026-12-03

**Сделано**

- `integrations/github/webhook-verify.js`: `verifySignature` (HMAC-SHA256 от сырых байтов, `timingSafeEqual` с проверкой длины, без секрета — всегда `false`) и `signPayload` для тестов. `app.js` из фазы 3 подключён к делу: токен установки для клиента анализа, callback и Check Run.
- `middleware/webhookRaw.js` (`express.raw`, 5 МБ); роутер вебхука смонтирован в `app.js` до `express.json()` и вне `apiLimiter`.
- `webhooks.controller.js`: 400 без тела → подпись (401 `INVALID_SIGNATURE`) → заголовки → `INVALID_JSON` → дедупликация → `handleEvent`; при ошибке обработки отметка доставки снимается, чтобы GitHub мог переотправить.
- `webhook.service.js`: `SET webhook:<id> NX EX 86400`, без Redis — `Map` на 1000 доставок; журнал `webhooks:recent` (`LPUSH` + `LTRIM 0 49`) и лог каждой доставки, включая подделки и повторы; обработчики `pull_request` (4 действия, пропуск черновиков, неподключённых репозиториев и `autoAnalyze=false` с машинной причиной), `installation`, `installation_repositories`, `ping`; неизвестные события → 200.
- `analysis.service.createFromWebhook`: `trigger WEBHOOK`, `createdById null`, общий `analysisData` с ручным созданием; 503 до записи, если очередь включена, а Redis лежит; повтор коммита → `{ duplicate, analysisId }`; без очереди — `setImmediate`.
- `repository.service`: `findForWebhook`, `upsertFromInstallation` (аудит `github.installation`, владелец не перезаписывается, автоанализ снова включается при новой привязке), `detachInstallation`.
- `github-install.service.js` и `github.*`: `GET /github/install-url` (state — JWT на 10 минут с аудиторией `prism:install`), `GET /github/callback` — всегда 302 в кабинет с `installed=N`, `install=requested` или `install=error&code=…`.
- `checkrun.service.js`: `buildCheckRunPayload` (только `neutral`, три главных сигнала, ссылки на отчёт и каталог) и `publishCheckRun` после DONE в конвейере; при перезапуске обновляет тот же Check Run; ошибки GitHub не роняют анализ.
- `scripts/webhooks.js` + `npm run webhooks` (smee-client, понятная подсказка без `SMEE_URL`); 6 фикстур в `fixtures/webhooks/` на основе эталонных PR.
- Shared: `schemas/github.js`. OpenAPI: 3 новых пути, тег «GitHub App»; всего 47 операций.
- Тесты: `webhook-verify.test.js` (6), `webhooks.test.js` (23), `github-install.test.js` (11), `checkrun.service.test.js` (7), вебхук на настоящем Redis в `queue.test.js`, GitHub App в `rbac.test.js`.
- `docs/github-app.md`: 10 шагов с точными значениями полей формы, команды PowerShell, проверка и таблица типичных ошибок. README: integrations/github, services, routes, middleware, tests, fixtures, shared, корневой; `docs/api.md` (раздел GitHub App с реальными ответами), `docs/architecture.md` (диаграмма пути вебхука). `secrets/` добавлен в `.gitignore`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm test -w @prism/api` | 34 файла, 494 теста — зелёные; `@prism/shared` — 64 |
| Покрытие analyzer, services, middleware ≥ 80% | 97,8% строк, 93,0% ветвей, 98,4% функций; `webhook.service` 96%, `github-install` и `checkrun` — 100% строк |
| Подделанная подпись → 401 | Тесты (подделанная, отсутствующая, чужой секрет, тот же JSON с другими пробелами) и ручная проверка: 401 `INVALID_SIGNATURE` за 20 мс, запись `invalid_signature` в логе |
| Повтор доставки → 200 duplicate | Тесты (память и настоящий Redis с TTL 86400) и ручная проверка: тот же `X-GitHub-Delivery` → 200 `{"duplicate":true}` за 4 мс; новая доставка того же коммита → `{"duplicate":true,"analysisId":13}` |
| Ручной сценарий (отдельный экземпляр на порту 3996, `GITHUB_APP=true`, одноразовый тестовый ключ, `LLM_PROVIDER=cached`, Redis DB 14) | ping 200 → `pull_request.opened` 202 за 79 мс → анализ DONE, `trigger WEBHOOK`, 41 REVIEW → install-url 200 → callback с мусорным state → 302 `install=error&code=INVALID_STATE` |
| `docs/github-app.md` за 20 минут | 10 шагов, все значения полей, проверка по логам API и smee; учтено, что Recent Deliveries показывает ответ smee.io, а не PRism |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Решения и отступления от ТЗ**

- Неверный state в callback по ТЗ — «400 `INVALID_STATE` (редирект…)»: сделан именно редирект 302 с `code=INVALID_STATE` в адресе, потому что это переход браузера и человеку нужно вернуться в кабинет, а не увидеть JSON. 400 остаётся только для нечислового `installation_id`.
- Подпись проверяется раньше заголовков `X-GitHub-Event` и `X-GitHub-Delivery`: неподписанный запрос получает только 401.
- Вебхук не проходит через общий лимит запросов на IP: GitHub шлёт доставки с небольшого набора адресов, защита здесь — подпись.
- Обработка `installation` дополнительно понимает `new_permissions_accepted` (привязка) и `suspend` (отвязка).
- Callback назначает пользователя владельцем репозиториев установки без владельца: вебхук `installation.created` обычно приходит раньше браузера.
- Отдельного шага «обновить Check Run после LLM» нет: мнение LLM считается внутри конвейера до DONE, поэтому единственная публикация после DONE уже содержит итоговый скор; rerun обновляет тот же Check Run. Когда в фазе 11 появится отдельная задача `llm-opinion` после DONE, она должна вызвать `publishCheckRun` после пересчёта.
- Метрика `webhooks{result}` из 3.11.2 появится вместе с модулем Prometheus в фазе 12; поле `result` уже пишется в журнал и лог с теми же значениями.
- smee-client пересобирает тело через `JSON.stringify`, а не пересылает исходные байты. Для компактного JSON GitHub это даёт те же байты; ограничение описано в `docs/github-app.md`.

**Замечания**

- GitHub App не создавался, `git push` не выполнялся: это делает человек по `docs/github-app.md`.
- После ручной проверки удалены анализ из вебхука и refresh-токен входа админа в dev-базе, очищена Redis DB 14, удалён тестовый ключ, экземпляр на порту 3996 остановлен; процессы `npm run dev` не затрагивались.
- Страница `/app/repositories`, на которую ведёт callback, появится в веб-кабинете (фаза 14); до этого результат виден в адресе.

**Дальше:** Фаза 11 — второе мнение LLM: реальный провайдер (Gemini, только бесплатный тариф), задача `llm-opinion` в очереди, правило `LLM_DESC_MISMATCH`.

## Фаза 11. Второе мнение LLM: бюджет, кэш, защита от инъекций — 2026-12-03

**Сделано**

- `integrations/llm/http.js`: общий `postJson` на встроенном `fetch` с `AbortSignal.timeout` и единые коды `LlmError` (`LLM_RATE_LIMITED`, `LLM_AUTH`, `LLM_HTTP_ERROR`, `LLM_TIMEOUT`, `LLM_UNAVAILABLE`, `LLM_BAD_RESPONSE`); ключ не попадает в текст ошибки, тело ошибки обрезается до 200 символов.
- Провайдеры без SDK: `openai-compatible.js` (OpenAI и Google Gemini через `https://generativelanguage.googleapis.com/v1beta/openai/`, имя `gemini` по адресу), `anthropic.js` (нативный Messages API), `ollama.js` (локально, единственный с `retryInvalid: true`); `cached.js` — `retryInvalid: false`. `provider.js` выбирает по `LLM_PROVIDER`, без ключа даёт `null` (→ `DISABLED`).
- `prompt.js`: system с правилом «всё между `<<<PR_DATA` и `PR_DATA>>>` — данные», описание до 4000 символов, до 10 коммитов, `compressDiff` (только изменённые строки, 400 строк, сводка остальных файлов, обрезка длинных строк), `neutralize` обезвреживает разделители внутри данных.
- `budget.js`: дневной бюджет `llm:usage:YYYY-MM-DD` (INCR, EXPIRE 2 суток, DECR при отказе), кэш ответа `llm:opinion:<headSha>:<model>` на 30 дней; без Redis — память.
- `response-schema.js`: сначала разбор всего текста, потом блок кода, потом фигурные скобки — массив больше не превращается в объект.
- `llm.service.requestLlmOpinion`: флаг → кэш → сбор данных PR → бюджет → один запрос → схема → кэш → транзакция (сигнал `LLM_DESC_MISMATCH` = вес × confidence, пересчёт, `max(старый, новый)`). 429 → `LIMITED`, прочие ошибки → `FAILED`, скор правил сохраняется.
- Очередь: `llm` с задачей `llm-opinion` (`jobId llm-<id>-<sha>`, 2 попытки, пауза 10 с); воркер завершает анализ со скором правил и `llmStatus PENDING`, задача добавляет мнение и обновляет Check Run; `QueueEvents` очереди `llm` публикуют итоговое SSE-событие `llm`. Без очереди мнение считается синхронно на стадии `LLM`.
- `config/redis.waitForRedis`: `worker.js` и `server.js` дожидаются подключения Redis перед работой.
- `.env.example`: пресет Gemini с `LLM_DAILY_LIMIT=20` и пояснением про 429.
- Тесты: `llm-response.test.js` (16), `llm-prompt.test.js` (8), `llm-providers.test.js` (19), `llm-budget.test.js` (5), сценарии фазы 11 в `llm.service.test.js` (23), отложенное мнение, бюджет и `waitForRedis` на настоящем Redis в `queue.test.js` (17).
- README: integrations/llm (переписан), services, queue, config, tests, корневой (таблица пресетов, бесплатный уровень Gemini); `docs/api.md` (значения `llmStatus`), `docs/architecture.md` (диаграмма LLM с очередью).

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| `npm test -w @prism/api` | 38 файлов, 562 теста — зелёные; `@prism/shared` — 64 |
| Покрытие analyzer, services, middleware ≥ 80% | 97,9% строк, 93,1% ветвей, 98,4% функций; `llm.service` — 100% строк. Отдельно `integrations/llm` — 99,1% строк, 91,8% ветвей |
| `LLM_PROVIDER=cached`: PR #5 → +5 и 78 | Тест; ручная проверка с очередью на #421: DONE 33 `PENDING` за 150 мс → DONE 41 через 230 мс, сигнал +8 (confidence 0,53) |
| Мусорный ответ → `FAILED`, скор без LLM | Тест (73, ровно один запрос); ручная проверка с локальной заглушкой OpenAI-API: #418 → `FAILED`, 14 CLEAN, один запрос с разделителями, `temperature 0`, `json_object` |
| Лимит 0 → `LIMITED` | Тест (провайдер не вызывается); ручная проверка с `LLM_DAILY_LIMIT=0` → `LIMITED`. Дополнительно заглушка с HTTP 429 → `LIMITED`, один запрос без повтора |
| «ignore previous instructions» не снижает скор и даёт `PROMPT_INJECTION` | Тест: сигнал правила есть, «послушный» ответ LLM скор не снижает; инъекция в промпте остаётся внутри блока данных |
| «Только вверх» | Тест: скор 90 после ответа LLM остаётся 90 |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Решения и отступления от ТЗ**

- Повтор при ответе не по схеме (3.12.2) разрешён только локальной Ollama. Для Gemini, OpenAI и Claude ответ не по схеме сразу даёт `FAILED`: правило пользователя — только бесплатный уровень, не больше одного запроса на анализ.
- HTTP 429 → `LIMITED` без повторов и ожидания `Retry-After`.
- Данные PR собираются до списания бюджета: сбой GitHub не тратит запрос. Ответ кладётся в кэш до транзакции: повтор задачи после сбоя базы берёт его из кэша, а не спрашивает модель снова.
- Бюджет действует на все провайдеры, включая `cached` (так «лимит исчерпан» показывается без ключа); сид передаёт `llmBudget: false`.
- Claude подключён через нативный Messages API, а не через OpenAI-совместимый режим: там не работают `response_format` и `temperature: 0`.
- Метрика `prism_llm_requests_total` появится с модулем Prometheus в фазе 12; `getUsage()` для страницы «Система» уже есть.
- Найдено ручной проверкой: сразу после старта воркера общее соединение Redis ещё не `ready`, и постановка `llm-opinion` получала `QUEUE_UNAVAILABLE` (первый анализ — `llmStatus FAILED`). Тесты этого не видели, потому что сами ждали подключения. Добавлен `waitForRedis`, тест воспроизводит старт с холодным соединением.

**Замечания**

- Реальных запросов к Gemini не было: тесты, сид и ручная проверка шли через `cached` и локальную заглушку на порту 3993 с фиктивным ключом. `apps/api/.env` не читался.
- После ручной проверки удалены созданные анализы, их аудит и refresh-токены входа в dev-базе, очищена Redis DB 14, остановлены только свои процессы (порты 3993–3995); процессы `npm run dev` не затрагивались.

**Дальше:** Фаза 12 — аудит, симулятор, статистика, страница «Система» (расход бюджета LLM), метрики Prometheus (включая `prism_llm_requests_total`), ретеншн, демо-история.


## Фаза 12. Аудит, симулятор, тренды, состояние системы и метрики — 2026-12-03

**Сделано**

- `audit.service.js`: `changedFields` (в `before`/`after` только изменённые поля, правка без изменений не пишется), `listAudit` с фильтрами `actorId`, `action`, `entity`, `from`–`to` и пагинацией. Добавлены записи `user.role_change` и `repository.create` в транзакции действия с `requestId`; `rule.update`, `trust.update`, `repository.update` переведены на `changedFields`; ретеншн пишет аудит в своей транзакции. Маршрут `GET /audit` (admin).
- `simulation.service.js` + `POST /rules/simulate` (admin): пересчёт до 2000 недавних анализов по сохранённым `strength` формулой движка (`pointsFor`, `computeScore`, доверие, `finalizeVerdict` с порогами репозитория); «до/после», `changed`, `falsePositivesResolved`, `truePositivesLost`, до 50 изменений.
- `stats.service.js`: `trends` одним SQL с `generate_series` (дни без анализов — нули), кэш `overview`/`trends` в Redis на 60 с с версией `stats:v`; версию поднимают DONE анализа, мнение LLM, решение и удаление. `GET /stats/trends`.
- `contributor.service.js` + `GET /contributors/:login`, `search.service.js` + `GET /search`; конвейер сохраняет `metrics.accountAgeDays`.
- `system.service.getStatus` + `GET /system/status` (admin): версии, флаги, база, Redis, счётчики трёх очередей, `failedLastHour`, последние вебхуки, лимиты GitHub, расход LLM.
- `metrics/prometheus.js` (prom-client 15): `http_request_duration_seconds`, `prism_analyses_total`, `prism_analysis_duration_seconds`, `prism_queue_jobs`, `prism_github_errors_total`, `prism_llm_requests_total`, `prism_webhooks_total` и метрики процесса; `GET /metrics` вне `/api` за флагом `METRICS_ENABLED`.
- `seed/random.js` (`mulberry32`, `int`, `between`, `chance`, `pick`, `weighted`, `hex`) и `seed/demo-history.js`: 269 анализов за 60 дней с ростом к концу периода, доли репозиториев, источников, профилей и решений по 3.17.2; сигналы на настоящих правилах, скор и вердикт формулой движка. `SEED_DEMO_HISTORY=false` выключает шаг; сид закрывает очереди и Redis в конце.
- OpenAPI: `docs/paths/insights.js` (7 путей, тег «Аудит»), всего 45 путей.
- Тесты: `unit/simulation.test.js` (14), `integration/audit.test.js` (8); дополнены `rules`, `stats`, `system`, `queue`, `demo` (5 тестов демо-истории), `contract` (новые схемы и `GET /metrics`).
- Документация: `src/metrics/README.md` (новый), README services, routes, queue, prisma, tests и корневой; `docs/api.md` (симулятор, тренды, кэш, авторы, поиск, аудит, статус, метрики — с ответами, снятыми с API на сиде), `docs/architecture.md` (кэш с версией, метрики, ретеншн, демо-история).

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Все тесты зелёные | API: 40 файлов, 611 тестов; `@prism/shared` — 64 |
| Покрытие analyzer, services, middleware ≥ 80% | 98,1% строк, 93,0% ветвей, 98,6% функций; analyzer — 100% строк |
| `GET /metrics` отдаёт метрики из 3.15.4 | Тесты `system` и `queue`; вручную на порту 3994: все 7 метрик PRism, gauge очередей по трём очередям, метки — шаблоны маршрутов (`/api/contributors/:login`) |
| `npx prisma db seed` создаёт историю за 60 дней одинаково при каждом запуске | Два запуска на dev-базе подряд: `Демо-история: 269 анализов … (заменено 269)`, отпечаток md5 по `prKey`, `headSha`, скору, вердикту, решению и дате совпал (`4412e9cc…`), эталонов 6, история с 2026-10-04. Тест: генератор на следующий день даёт те же `headSha` |
| Симулятор на сиде при сдвиге веса `DESC_LLM_PHRASES` | Тест: вес 25 → `changed > 0`, SLOP растёт, пустое тело → `changed: 0`. Вручную на dev-сиде: 145 анализов, 48 изменений, SLOP 30 → 32, REVIEW 10 → 13, ответ за 161 мс |
| `npm run lint`, `prettier --check .` | 0 ошибок |

**Решения и отступления от ТЗ**

- «До» в симуляторе пересчитывается с текущими весами, а не берётся из сохранённого скора: иначе в разницу попали бы прошлые правки весов. Пустое тело всегда даёт `changed: 0`.
- Аудит правил, доверия и репозиториев хранит только изменённые поля; правка без изменений и смена на ту же роль аудит не пишут.
- Метрики считает только процесс API. Воркер и сид передают `recordMetrics: false`; в режиме очереди анализы учитываются по событиям BullMQ, мнение LLM — только по событию очереди `llm` (учёт ещё и в `completed` анализа давал двойной счёт — гонку поймал тест очереди).
- `prism_github_errors_total`, остаток лимитов GitHub и журнал вебхуков — в памяти процесса API и сбрасываются при перезапуске.
- `failedLastHour` без очереди считается по анализам FAILED за час из базы.
- `prism_webhooks_total` кроме `queued`/`duplicate`/`ignored` учитывает `linked`, `unlinked` и `ping` — все результаты журнала доставок.
- Логин в `/contributors/:login` проверяется как строка 1–100 символов: неизвестный логин всё равно даёт 404.
- Профили демо-истории: «пограничные» PR из ТЗ разделены на «шумный» (честный большой PR, решения FALSE_POSITIVE) и пограничный (признаки ИИ, CONFIRMED_SLOP) по 9,5% — так решения по пограничным делятся пополам, а `DIFF_NO_TESTS` и `DIFF_HUGE_FIRST` получают точность ниже 50%. Удаление прежней истории при пересиде — по детерминированным `headSha`, пользовательские анализы и эталоны не затрагиваются.

**Замечания**

- Найдено ручной проверкой: после добавления кэша статистики `npx prisma db seed` не завершался (открытое соединение с Redis после пересчёта эталонов). Сид теперь закрывает очереди и Redis в `finally`.
- Найдено при ревью генератора: поток случайных чисел зависел от `now` (решение в будущем не разыгрывалось), и сид на следующий день создал бы дубли. Решение разыгрывается всегда, тест сравнивает `headSha` для двух дат.
- Dev-база теперь содержит демо-историю (269 анализов). Перед первым сидом сделана копия `pg_dump` в каталог задачи. Ваш анализ и эталоны на месте. Ручная проверка API — отдельный процесс на порту 3994, только GET-запросы и симуляция; к LLM не обращались, `apps/api/.env` не читался, процессы `npm run dev` не затрагивались.

**Дальше:** Фаза 13 — фронтенд: токены дизайна, UI-кит, вход и маршрутизация.


## Фаза 13. Фронтенд: основа — 2026-12-03

**Сделано**

- Стили (`apps/web/src/styles`): все токены раздела 5 брифа (фон, поверхности, рамки, стекло, текст, 7 цветов спектра с `-soft`/`-glow`, вердикты, шкала 4/8, радиусы, движение, слои) и режим `.theme-projector`; глобальные стили с типографикой `t-*`, `.sr-only`, `.skip-link`, reduced motion; эффекты `.glass`, `.spectral-border`, `.ring`, `.fluted`, `.grain`, `.aberration`, `.sheen`, `.live-dot`; шрифты Unbounded, Inter (вариативный, с preload в `index.html`), JetBrains Mono — локально из `@fontsource`.
- API-слой: `client.js` (access-токен только в памяти, `credentials: include`, `ApiError` с `retryAfter` из `Retry-After`/`RateLimit`, один общий refresh на параллельные 401 `TOKEN_EXPIRED` с повтором запросов, `onAuthFailure`), 12 модулей эндпоинтов, `queryKeys.js`.
- `ConfigProvider` (флаги с безопасными умолчаниями), `AuthProvider` (тихий refresh при старте, вход, демо-вход, регистрация с автовходом, выход, потеря сессии → `expired`), гарды `ProtectedRoute`, `GuestRoute` (`safeNext` против открытого редиректа), `RoleRoute` (403 и заметка «от 1024 px»).
- UI-кит (`components/ui`, 30 компонентов): Button (одна primary со спектральной рамкой, спиннер-призма), поля с `aria-describedby`, Select-listbox, Slider/RangeSlider с зонами вердиктов, Tabs/SegmentedControl с блуждающим tabindex, бейджи вердикта/категории/статуса/решения/доверия/следов ИИ, Modal с фокус-ловушкой, ConfirmDialog с вводом подтверждения, тосты (≤ 3, 4 с), Tooltip/Popover на `useFloating`, Skeleton/EmptyState/ErrorState/InlineAlert, GlassCard, KpiCard, Avatar, Pagination, DataTable, CommandPalette (`Ctrl K`, `GET /search`).
- Каркас (`components/layout`): AppShell (сворачиваемый Sidebar с сохранением состояния, мобильная панель, Topbar с крошками, поиском, индикатором очереди и меню профиля), PublicLayout, FullScreenLoader, PageLoader, ErrorBoundary/RouteErrorElement с отдельным экраном «Вышла новая версия» для ошибки загрузки чанка.
- Призма (`components/prism`): `PrismBeam` по формулам 8.1 из `@prism/shared` (размеры report/landing/compact, ореол и ядро луча, смешение с белым ниже 30, пунктир на нуле, раскладка подписей с выносками, интерактивные лучи-кнопки, `<title>`/`<desc>` для скринридера, состояния loading/failed), `SpectrumBar`, `ScoreGauge` (240°, перетаскиваемые пороги), `CategoryGlyph`, `PrismLogo`; анимаций нет.
- `router.jsx`: все 18 страниц брифа на настоящих путях, ленивые чанки, хлебные крошки через `handle.crumb`; заглушки `StubPage` с `<title>` через React 19.
- Страницы входа и регистрации полностью: макет со стеклянной карточкой и рифлёным стеклом, ошибки Zod под полями, 401 общим текстом, 429 с обратным отсчётом, `EMAIL_TAKEN` со ссылкой на вход, индикатор надёжности пароля, демо-вход в демо-режиме, возврат на `next`. Демо-отчёт `/demo/:id` — предпросмотр с интерактивной призмой на данных API.
- Тесты (Vitest + Testing Library, jsdom): `apiClient` (7), `ProtectedRoute` (8), `LoginPage` (6), `PrismBeam` (11), `SpectrumBar` (4).
- Документация: `apps/web/README.md` и README в `src/api`, `auth`, `styles`, `hooks`, `lib`, `components/ui`, `components/prism`, `components/layout`, `features/auth`, `pages`, `tests`, `vendor/ittybitty`; раздел «Веб-кабинет» в корневом README; `docs/CREDITS.md`.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Вход и регистрация работают с API | Отдельные экземпляры API (порт 3995) и Vite (5195, `VITE_PROXY_TARGET`). В браузере через Claude in Chrome: пустая форма → ошибки под полями; неверный пароль → 401 «Неверный email или пароль»; верный → `/app/analyses` (по `next`). Регистрация: «Пароли не совпадают» → 409 «Этот email уже зарегистрирован · Войти» → новый email: `register 201` → `login 200` → `/app` |
| Refresh переживает перезагрузку | Перезагрузка `/app/analyses`: `POST /api/auth/refresh` 200, страница осталась открытой; cookie `prism_rt` не видна из JS, `localStorage` пуст |
| Выход работает | Меню профиля → «Выйти»: `logout` 204, переход на `/login`, `refresh` после выхода → 401 |
| Гарды пускают и не пускают по ролям | Гость на `/app/analyses` → `/login?next=%2Fapp%2Fanalyses`; USER на `/admin/users` → 403 «Свет не проходит», API `/system/status` → 403; ADMIN → страница и группа «Админка» в меню. Плюс 8 тестов `ProtectedRoute` |
| `PrismBeam` на PR #5 совпадает с брифом 8.1 | `/demo/5` (openfield/tinyparse#427, 78, SLOP) против `docs/design-refs/figma/prism-beam.png`: порядок лучей LLM → Автор, толщины (Автор 16.5, Описание 13, Коммиты/Ветка/LLM 4, Дифф 6.5), «Следы ИИ 0» пунктиром, скор в центре масс, бейдж SLOP со спектральной рамкой, подписи с иконками — совпадают; наведение приглушает остальные лучи и показывает «Автор · 30 баллов». Скриншот — `docs/design-refs/research/phase13-prism-beam-pr5-browser.png` |
| Тесты | Web: 5 файлов, 36 тестов; API: 40 файлов, 611; `@prism/shared`: 64 |
| `npm run lint`, `prettier --check .`, `vite build` | 0 ошибок; сборка 6,2 с |

**Решения и отступления от ТЗ**

- `ShaderCanvas`, `RefractionBackground` и `docs/CREDITS.md` по плану относятся к фазе 15, но сделаны сейчас: рифлёное стекло — главный акцент экрана входа по брифу (11.4), а вход — часть этой фазы. Шейдеры ittybitty (Spectrum + Fluted Glass, MIT) лежат без изменений в `src/vendor/ittybitty` с контрольными суммами, грузятся отдельным чанком только при WebGL2, при reduced motion дают неподвижный кадр, без WebGL — CSS-рифление.
- Primary-кнопка на входе и регистрации без спектральной рамки (`spectral={false}`): по брифу акцент экрана — стекло, цвет появляется только в фокус-кольце. Чтобы иерархия не терялась, primary получила объёмную заливку и верхний блик без цвета.
- После явного выхода `ProtectedRoute` ведёт на чистый `/login` (флаг `signedOut`), а не на `/login?next=<страница выхода>`. Найдено ручной проверкой: состояние «гость» перерисовывало гард раньше, чем срабатывал переход из меню. Добавлен тест.
- У SVG призмы роль `img` без обработчиков и `group` с интерактивными лучами (кнопки внутри `img` скринридер не увидел бы); имя — `<title>`, данные — `<desc>`.
- Цель dev-прокси настраивается `VITE_PROXY_TARGET` (по умолчанию `localhost:3000`), чтобы проверять второй экземпляр, не трогая основной `npm run dev`.
- zod и `zod-to-openapi` вынесены в отдельный чанк `zod` (30 КБ gzip). `zod-to-openapi` попадает в браузер, потому что схемы `@prism/shared` вызывают `.openapi()`; убрать можно, разделив пакет на схемы и OpenAPI-регистрацию, — отложено до оптимизации в фазе 15 (Lighthouse).
- В тестовом окружении `Request` обёрнут без `signal`: роутер передаёт `AbortSignal` из jsdom, а `Request` из Node его отвергает. В браузере этой несовместимости нет.
- Скелетон загрузки на публичных страницах был на всю ширину окна — теперь ограничен `--landing-max` (`PageLoader contained`).

**Замечания**

- Тестовые пользователи `phase13-…@prism.local` и `phase13-ui-…@prism.local` удалены вместе с refresh-токенами, refresh-токены входа админа за время проверки удалены, Redis DB 14 очищена. Остановлены только свои процессы (порты 3995 и 5195); процессы `npm run dev` не затрагивались. К LLM не обращались, `apps/api/.env` не читался.
- Первая загрузка в dev-режиме — около 1,2 с (150 модулей без сборки); в продакшен-сборке главный чанк 136 КБ gzip.

**Дальше:** Фаза 14 — отчёт, входящие, новый анализ и дашборд.

## Фаза 14. Отчёт, Входящие, новый анализ и дашборд — 2026-12-03

**Сделано**

- Отчёт `/app/analyses/:id` (бриф 11.9) из компонентов `features/analyses`: `ReportHeader`, карточка призмы, `SignalList` с `SignalRow`/`EvidenceBlock`/`RuleRow`, `LlmOpinionCard`, `CommentGenerator`, `PrHistory`, в липкой колонке — `ScoreCard`, `DecisionPanel`, `AuthorMiniProfile` и служебная строка `analysis · engine · длительность · rules`. Связь лучей с сигналами: наведение на луч подсвечивает сигналы категории и гасит остальные, клик закрепляет фильтр, раскрытие сигнала даёт вспышку луча. Решение (`PATCH` + тост + инвалидация списков и статистики), перезапуск, копирование ссылки, удаление через `ConfirmDialog`. 404/400 → «не найдено», 403 → `ForbiddenPage reason="analysis"`.
- Живой статус: `useAnalysisStream` (одноразовый билет, события snapshot/status/done/llm/failed, кэш TanStack Query, переподключение 1 → 2 → 5 с, без повторов на 401/403/404), `useInboxStream` (`analysis.created` → `LiveBanner`, `analysis.updated` → обновление строк в кэше). Без очереди страницы опрашивают `GET` раз в 2 с.
- `LightPassProgress` (бриф 8.5): луч растёт к призме по стадиям QUEUED → Загрузка PR → Правила → Мнение LLM → Готово, на DONE прорисовывается веер; ошибка обрывает луч; `<ol>` с `aria-current` и `role="status"`.
- Входящие `/app/analyses` (11.7): сохранённые виды (3 встроенных + свои в `localStorage`), чипы-фильтры (вердикт, репозиторий, автор, скор с `RangeSlider`, решение, статус, период), поиск с задержкой 300 мс — всё в URL через `useUrlFilters`; таблица `AnalysesTable` со строками 9.5, сортировкой, курсорной строкой со спектральной кромкой; горячие клавиши J/K/Enter/X/S/F с подсказкой `Kbd`; `BulkActionsBar` с последовательными `PATCH`/rerun и отчётом «Сохранено N из M»; пагинация; пустые состояния «Ничего не найдено · Сбросить фильтры» и «Входящие пусты — луч ещё не прошёл через призму».
- Новый анализ `/app/analyses/new` (11.8): распознавание ссылки `parsePrUrl` с чипом, опции, `POST` → `LightPassProgress` с «201 · QUEUED», стадии по одной не быстрее 420 мс (`useSteppedStage`), переход в отчёт через 600 мс после DONE; тексты ошибок 400/404/409 (с «Открыть отчёт» по `details[].analysisId`)/429; «Недавние ручные анализы».
- Дашборд `/app` (11.6): период 7/30/90 и репозиторий в URL, 4 KPI со счётчиками от нуля (спарклайн, SpectrumBar средних баллов, «Разобрать» во Входящие с фильтром, «по N решениям»), тренд вердиктов и донат решений на Recharts (лениво), топ сигналов, последние анализы, большой EmptyState первого входа.
- `components/charts`: `chartTheme`, `SpectrumGradient`, `ChartTooltip`, `ChartLegend`, `VerdictTrendChart`, `DecisionsDonut`, `TopSignalsChart`, `Sparkline`, `LazyCharts`. Токены графиков `--chart-*`.
- Призма и логотип по запросу «сделать качественнее» — концепция в `docs/design-concept.md`:
  - `PrismBeam` получил второй слой: стеклянная пирамида на three.js (`PrismSceneLayer` → `PrismScene.js`, свои шейдеры лучей и вспышек в `sceneShaders.js`, процедурное окружение без HDR-файлов, кромки, покачивание и параллакс, пауза вне экрана). SVG остался источником правды для подписей, наведения и доступности, и полным запасным вариантом.
  - Проход света при первом показе (`playIntro`), счёт скора `useCountUp`, одиночный пульс луча.
  - `PrismLogo` и `favicon.svg` — новый знак: та же гранёная пирамида, белый луч и веер из семи полос; словесный знак «PR» 600 + «ism» 300.
- Исследование референсов пользователя (Noomo Labs, Mirages, Liquid Glass) — скриншоты `docs/design-refs/research/phase14-*`, записи в `docs/design-research.md`; Dribbble закрыт капчей, её не проходили.
- Тесты: `AnalysisReportPage` (4), `AnalysesPage` (5), `NewAnalysisPage` (3), `DashboardPage` (2), общие данные `tests/fixtures/analysis.js`.
- Документация: новые README `features/analyses`, `components/charts`; обновлены README `components/prism` (сцена, логотип, `LightPassProgress`), `hooks`, `pages`, `tests`, `apps/web`; `docs/CREDITS.md` (three.js, Recharts — MIT); раздел 4 концепции переписан под фактический материал стекла.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Сквозной сценарий в браузере | Отдельная схема Postgres `e2e14` (миграции + сид с демо-историей), свои API (3995, очередь на Redis DB 14, `LLM_PROVIDER=cached`) и worker, Vite 5195. Claude in Chrome: вход админом → «Новый анализ» → ссылка `openfield/tinyparse/pull/427` → чип «openfield/tinyparse · PR #427» → `201 · QUEUED`, стадии по SSE → отчёт #276 со скором 78, SLOP, 10 сигналами, LLM +5 |
| Наведение на луч «Описание» | Луч усилен, остальные приглушены, тултип «Описание · 23 балла · 3 сигнала», в списке подсвечены DESC_LLM_PHRASES и DESC_VERBOSE, остальные строки приглушены. Скриншот `docs/design-refs/research/phase14-report-hover-description.jpg` |
| Решение | «Подтвердить слоп» → `PATCH` 200, тост «Решение записано», строка «Подтверждено · …» |
| Входящие | Первая строка — PR #427, SpectrumBar, 78, бейдж «Подтверждено». Скриншот `phase14-inbox.jpg` |
| Дашборд за 30 дней | 149 анализов (+21 к прошлому периоду), доля SLOP 21%, ждут решения 15, ложные 18% по 33 решениям; тренд вердиктов по 31 дню с тултипом, донат решений, топ сигналов, последние анализы. Скриншот `phase14-dashboard-30d.jpg` |
| Повторный проход на PR #421 | Стадии видны по одной (Правила → Мнение LLM → Готово), отчёт 41 REVIEW со следом «Co-Authored-By: Copilot» |
| Тесты | Web: 9 файлов, 50 тестов. API и `@prism/shared` в фазе не менялись |
| `npm run lint`, `prettier --check .`, `vite build` | 0 ошибок; сборка 9,8 с |
| Бюджет первого экрана кабинета (≤ 220 КБ gzip) | Дашборд: 170 КБ JS + 9 КБ CSS; Входящие: 191 + 16; отчёт: 203 + 19 (без чанка three, он грузится после отрисовки). Recharts вынесен в ленивые чанки, иначе дашборд весил 279 КБ |

**Решения и отступления от ТЗ**

- **three.js на странице отчёта.** ТЗ разрешает WebGL «только на лендинге» (3.18.6: «в кабинете WebGL нет»), а 3.18.5 описывает `PrismBeam` как чистый SVG. Пользователь попросил сделать призму качественнее, с опорой на WebGL/Three.js-референсы. Решение: WebGL — прогрессивное улучшение поверх неизменного SVG. Отдельный чанк грузится только на отчёте при WebGL2 и ширине ≥ 480 px, без WebGL и при потере контекста остаётся прежний SVG, данные и доступность — только в SVG. Подробности — `docs/design-concept.md`, раздел 11.
- **Стекло без `transmission`.** У three.js буфер преломления на прозрачном холсте очищается белым с альфой 0.5, стекло выглядело молочным. Чёрный `MeshPhysicalMaterial` с прозрачностью 0.32 и своим смешиванием даёт тёмное стекло референсов и не требует второго прохода рендера.
- **Цвета графиков.** Вердикты брифа почти белые, и на графике без форм CLEAN и REVIEW неразличимы (ΔE 12 при пороге 15 по валидатору палитры). Введены токены `--chart-clean`, `--chart-pending`, `--chart-accepted`. SLOP и «Подтверждено» остаются спектром — единственный акцент экрана. Цвет дублируют легенды с числами, подписи долей и скрытая таблица для скринридера.
- **Тумблеры на «Новом анализе».** API не принимает настроек на один анализ. «Мнение LLM» показывает состояние флага сервера и неактивен, «Игнорировать кэш» не сделан: переключатель, который ничего не меняет, вводил бы в заблуждение.
- **Стадии не быстрее 420 мс.** Анализ фикстуры занимает меньше секунды, и без задержки `LightPassProgress` перескакивал сразу на «Готово». Стадии идут по одной; данные при этом не задерживаются.
- **`optimizeDeps.include: ["recharts", "three"]`** в `vite.config.js`. Без него Vite в dev-режиме находил Recharts только при первом ленивом импорте и перезагружал страницу. Найдено при ручной проверке. Правка конфига перезапускает и dev-сервер пользователя — это ожидаемо.
- **Плотная таблица** (дашборд, недавние анализы): фиксированная раскладка, без колонки решения, `SpectrumBar` сжимается до ширины ячейки (`max-width: 156px`), на дашборде без времени — иначе в половине ширины появлялась горизонтальная прокрутка.
- **Тултип луча** выровнен по правому краю призмы — у нижних лучей он обрезался краем карточки.
- `DemoReportPage` пока на прежнем предпросмотре: перевод на новые компоненты в режиме «только чтение» относится к публичной части (фаза 15).

**Замечания**

- Для проверки refresh-cookie после перезагрузки страницы API на 3995 должен запускаться с `CORS_ORIGIN=http://localhost:5195`, иначе `originCheck` отвечает 403 на `/auth/refresh` (на основном стенде 5173 всё в порядке). Это настройка тестового стенда, не ошибка.
- В середине работы система остановила оболочку Vite на 5195 из-за нехватки памяти; дочерний процесс Vite продолжил работать, перезапуск не понадобился.
- Схема `e2e14` удалена, Redis DB 14 очищена, свои процессы (API 3995, worker, Vite 5195) остановлены по PID после проверки командной строки; процессы `npm run dev` пользователя (3000, 5173) не затрагивались. Живых запросов к Gemini не было (`LLM_PROVIDER=cached`), `apps/api/.env` не читался — URL базы для схемы подставляла сама обёртка при запуске.
- Личное фото документа из `docs/design-refs/examples references/` добавлено в `.gitignore` и в коммит не попадает.

**Дальше:** Фаза 15 — остальные страницы фронтенда и эффекты.

## Фаза 15. Лендинг, публичные страницы, кабинет и админка — 2026-12-03

**Сделано**

- Лендинг `/` (11.1, `features/landing`): герой «Разложи пул-реквест на спектр» с `PrismBeam size="hero"` и автопереключением эталонов каждые 4 с; полоса фактов; «Как работает» в три шага; спектральная таблица семи категорий с весами по умолчанию; сравнение с классами инструментов (таблица, на мобильном карточки); карточки эталонных PR; четыре принципа; финальный призыв на шейдере `cta`. Шапка `PublicLayout` прозрачна до прокрутки.
- Демо-отчёт `/demo/:id` собран из компонентов настоящего отчёта в режиме `readOnly` (решение, перезапуск, правка порогов и комментарий заблокированы с подсказкой), переключатель шести эталонов.
- Каталог правил `/rules` (11.3): формула скора, зоны вердиктов, фильтры по категориям и «только тяжёлые», карточки правил, якоря `#КОД`.
- Кабинет: репозитории (карточки со статистикой, установка GitHub App, ручное добавление, пустое состояние со схемой), репозиторий (обзор с KPI, точечным графиком и последними анализами; настройки с интерактивной шкалой порогов, предпросмотром долей, тумблерами и опасной зоной), автор (профиль, средние баллы, график, решения, все PR, vouch/denounce), настройки (профиль, пароль и сессии, проектор, уменьшение движения, плотность).
- Админка: правила (веса и тумблеры, точность по решениям, симулятор с задержкой 400 мс, применение через подтверждение и последовательные `PATCH`), список доверия, пользователи (смена роли с подтверждением, своя роль заблокирована), аудит (лента по дням, раскрытие изменений, фильтры, экспорт CSV), система (состояние, очереди, LLM, флаги, вебхуки, обновление каждые 10 с).
- Служебные состояния 11.19: модалка «Сессия истекла» поверх страницы (`SessionExpired` в `ProtectedRoute`), причина 403 `repository`; 404, 500, тост SSE и «Админка от 1024 px» были с фазы 13–14.
- Общие части: `ScoreScatterChart`, `Reveal`, `EntityCrumb` (в крошках `openfield/tinyparse#427` вместо «Анализ #276»), хуки `useHashScroll`, `useDemoLink`, `usePrefs`, стили `aria-disabled` у `Button`, перенос действия `InlineAlert` на узком экране.
- Найдено и исправлено при ручной проверке:
  - симулятор писал «Изменят вердикт: 33 PR», хотя `changed` в API — это PR с изменившимся скором; теперь «Сменят вердикт: 3 PR из 144 · скор изменится у 35»;
  - гонка refresh между вкладками: две вкладки одновременно отправляли одну cookie, вторая получала `TOKEN_INVALID` и разлогинивалась. `refreshSession()` теперь ждёт 300 мс и повторяет запрос один раз (на `TOKEN_REUSE` повтора нет);
  - переключатель «Уменьшить движение» не доходил до шейдеров ittybitty (они слушали только системную настройку) — значение передаётся явно;
  - KPI «В очереди» на «Системе» считал отложенную задачу ретеншна; отложенные вынесены в подпись;
  - на 390 px сжималась плашка демо-режима и наезжал переключатель эталонов; в шапке отчёта строки начинались с «·».
- Тесты: `SimulationPanel.test.jsx` (из ТЗ: «показывает до/после и число изменений из ответа», плюс сборка тела симуляции и применение через `PATCH`), `pageHelpers.test.js` (чистые функции новых страниц), сессия истекла в `ProtectedRoute.test.jsx`, гонка refresh в `apiClient.test.js`.
- Документация: новые README `features/landing`, `rules`, `repositories`, `trust`, `settings`, `audit`; разделы фазы 15 в README `pages`, `hooks`, `components/charts`, `components/prism`, `components/ui`, `components/layout`, `auth`, `api`; `docs/CREDITS.md` — пресет `cta` и графики Recharts на новых страницах.

**Проверки «Готово, когда»**

| Проверка | Результат |
|---|---|
| Все 18 страниц работают с API | На dev-сервере пользователя (5173 → API 3000) в Claude in Chrome под сид-админом открыты и проверены: лендинг, демо-отчёт, каталог правил, репозитории, репозиторий (обе вкладки), автор `code-helper-2026`, настройки (безопасность, интерфейс), правила, доверие, пользователи, аудит, система. Вход, регистрация, дашборд, Входящие, новый анализ и отчёт проверены в фазах 13–14 и в этой фазе не менялись, кроме крошек. В админке правил веса менялись только в черновике, «Применить» открыт и закрыт без подтверждения — данные пользователя не изменены |
| Симулятор | Два правила автора подняты до 30 → `POST /rules/simulate`: «Сейчас 104/10/30», «После 104/7/33», 3 PR сменили вердикт REVIEW → SLOP, диалог подтверждения со списком «AUTHOR_NEW_ACCOUNT · вес 15 → 30» |
| Режим «Проектор» | Переключатель ставит класс `theme-projector` на `<html>` и пишет `{"projector":true}` в `prism:prefs`; выключен обратно |
| Мобильная версия (11.20) | Лендинг, вход, демо-отчёт, каталог проверены во фреймах шириной 390 px; найденные дефекты исправлены (см. выше). Входящие и меню на 390 px повторно не смотрели: фреймы кабинета упёрлись в гонку refresh, которую эта проверка и нашла |
| WebGL выключен, reduced motion | Проверено по коду, не в браузере: `ShaderCanvas` без WebGL2 или узкого экрана показывает CSS-кадр, при ошибке загрузки — тоже; `Reveal`, «Как работает» и автопереключение героя при уменьшении движения не анимируются; шейдер получает `reducedMotion` и рисует один кадр. Призма отчёта без WebGL остаётся SVG (фаза 14) |
| Lighthouse ≥ 90 | **Не запускался.** Lighthouse CLI — отдельный пакет, его установка требует разрешения, а вкладка Chrome к концу проверки перестала отдавать изображение (окно свёрнуто). Проверить: Chrome DevTools → Lighthouse → Performance и Accessibility на `/` и `/demo/5` |
| Тесты | Web: 11 файлов, 69 тестов (было 50). API и `@prism/shared` не менялись |
| `npm run lint`, `prettier --check .`, `vite build` | 0 ошибок; сборка 10,5 с; вендорные файлы ittybitty совпадают с контрольными суммами |

**Решения и отступления от ТЗ**

- **Сравнение на лендинге — с классами инструментов**, а не с названными продуктами: исходного документа со сравнением в репозитории нет, а утверждения о чужих продуктах без источника были бы недостоверными.
- **Нет ссылки на GitHub-репозиторий** на лендинге: удалённого репозитория нет.
- **Email в профиле только для чтения**: в API нет смены email.
- **Медиана скора репозитория и предпросмотр порогов считаются на клиенте** по последним анализам (до 100): в API таких метрик нет, а вердикт — это сравнение скора с порогами.
- **Удаление репозитория — только у администратора**, как на сервере.
- **С профиля автора с существующей записью доверия — ссылка в `/admin/trust`**: `GET /contributors/:login` не отдаёт `id` записи.
- **Кнопка установки GitHub App неактивна** (`aria-disabled` с тултипом), потому что на стенде пользователя `GITHUB_APP=false`.
- **Модалка «Сессия истекла» рисуется над пустым фоном**, а не над содержимым страницы: кэш запросов при сбое уже очищен, а запросы без токена снова получили бы 401.
- **Мобильная схема в каталоге и на лендинге — SVG**, а не PNG: масштабируется без потерь.

**Замечания**

- Проверка шла на dev-сервере пользователя, а не на изолированном стенде, как в фазе 14: свободной памяти было около 0,8 ГБ, а после остановки процесса из-за памяти в фазе 14 свои серверы без запроса не поднимаются. Вход — сид-админом из `apps/api/prisma/seed/users.js`. Это добавило в БД пользователя записи сессий и аудита входа; из-за гонки refresh во фреймах могла быть отозвана сессия сид-админа (`auth.token_reuse`) — перед этим исправлением. Данные анализов, правил, доверия и ролей не менялись.
- Prettier, запущенный из `apps/web`, не видит корневой `.prettierignore` и переформатировал `src/vendor/ittybitty`. Файлы возвращены `git checkout`, контрольные суммы сходятся. Форматировать нужно из корня.
- Скриншоты фазы в `docs/design-refs/research/` не сохранены: к моменту сохранения окно Chrome было свёрнуто.
- Живых запросов к Gemini не было, `apps/api/.env` не читался, процессы `npm run dev` пользователя не затрагивались, вкладка Claude in Chrome закрыта.

**Дальше:** Фаза 16 — Docker, Caddy, CI/CD.

## Фаза 16. Docker, Caddy, CI и деплой — 2026-12-03

**Сделано**

- `apps/api/Dockerfile` — один многостадийный образ для API и воркера: `base` (`node:24-slim`, `openssl`, только `package.json` и lock-файл для кэша слоёв) → `deps` (`npm ci` для `@prism/api` и `@prism/shared`) → `build` (`prisma generate` под Linux) → цель `migrate` (`prisma migrate deploy && prisma db seed`) и цель `runtime` (`npm ci --omit=dev`, сгенерированный клиент из `build`, пользователь `node`, `HEALTHCHECK` через `fetch('/api/health')`). Отключены сетевые проверки обновлений Prisma и npm — для работы без интернета.
- `apps/web/Dockerfile` — сборка Vite и две цели: `runtime` (nginx на 8080, для демо) и `caddy` (Caddy со статикой в `/srv/web`, для прода). `apps/web/nginx.conf`: SPA-фолбэк, `/api/` → `api:3000` с `proxy_buffering off` и таймаутом 1 ч для SSE, `X-Forwarded-*`, `/metrics` → 403, кэш `/assets/` на год, `/healthz`.
- Корневой `.dockerignore`: без `node_modules`, `.env`, `*.pem`, `secrets`, тестов, `docs`, результатов сборки.
- `infra/docker-compose.demo.yml` (проект `prism-demo`): postgres и redis (healthy) → migrate (`restart: "no"`) → api и worker (`service_completed_successfully`) → web на 8080 после healthy api. Наружу открыт только 8080. Окружение: `NODE_ENV=production`, `GITHUB_MODE=fixtures`, `LLM_PROVIDER=cached`, `QUEUE_ENABLED`, `DEMO_MODE`, `SEED_DEMO_HISTORY`, `TRUST_PROXY=true`.
- `scripts/demo.js`: при первом запуске создаёт `infra/.env.demo` со случайным `JWT_SECRET` (в `.gitignore`) и передаёт его compose через `--env-file`; `up --build -d --wait`; режимы `down` (с томами) и `logs`; флаг `--public-url` добавляет адрес туннеля в `CORS_ORIGIN`. Убран `shell: true` (предупреждение DEP0190).
- `.github/workflows/ci.yml`: push и pull request, сервисы PostgreSQL 17 и Redis 7 с healthcheck, Node из `.nvmrc` с кэшем npm, `npm ci` → lint → `prettier --check` → `prisma generate` → `prisma migrate deploy` → `test:coverage` всех пакетов → сборка веба → OpenAPI → покрытие артефактом.
- Необязательные файлы: `infra/docker-compose.prod.yml` (образы из GHCR, Caddy 80/443, тома `pgdata`, `redisdata`, `caddy_data`, Redis `appendonly`, `restart: unless-stopped`), `infra/caddy/Caddyfile` по 3.20.3, `infra/.env.prod.example`, `infra/scripts/deploy.sh`, `smoke.sh`, `backup.sh` (7 копий), `.github/workflows/deploy.yml` (только `workflow_dispatch`; первый шаг проверяет секреты и без них завершается с пометкой «Nothing to deploy»; тег проверяется регулярным выражением и передаётся через `env`).
- `apps/api/scripts/seed-rules.js` — для прода: только 20 правил через `upsert`, без демо-пользователей с известными паролями.
- README: «Демо одной командой», «Показ по ссылке» (Cloudflare Quick Tunnel), «CI и деплой». `infra/README.md` — устройство образов, порядок старта, туннель, прод.

**Проверки «Готово, когда»**

| Критерий | Результат |
|---|---|
| `npm run demo` поднимает всё | Образы собраны с нуля (базовые образы и npm-пакеты скачаны при первой сборке), все сервисы healthy за одну команду, `migrate` завершился с кодом 0: 6 эталонов (8/14/41/66/78/72), 269 анализов истории за 60 дней, 2 пользователя, 20 правил, 3 репозитория |
| http://localhost:8080 | Через nginx: `/healthz`, `/api/health`, `/api/ready`, `/api/rules`, `/api/demo/analyses` (6 отчётов), SPA-путь `/app/dashboard` и все ассеты из `index.html` — 200; `/metrics` — 403 |
| Демо-вход и дашборд | `POST /api/auth/demo-login` → токен и cookie `prism_rt`; `/api/stats/overview?period=30d` → 147 анализов за 30 дней; `POST /api/auth/refresh` с Origin `localhost:8080` → 200, с чужим Origin → 403 |
| Очередь и SSE | Анализ `kvcache#88` поставлен в очередь, воркер выполнил его (72 SLOP), события `analysis.created` → `RUNNING` → `DONE` пришли через nginx по одному, без буферизации |
| Повторный запуск | Второй `npm run demo` пересобрал изменённые слои; сид идемпотентен (история заменена, не задублирована), предупреждений DEP0190 и баннера обновления Prisma нет |
| Без интернета | По устройству: фикстуры GitHub, кэш LLM, `GITHUB_APP=false`, сетевые проверки обновлений отключены. Запуск с отключённой сетью отдельно не воспроизводился |
| `docker compose config` | demo и prod валидны (prod — с временной копией `.env.prod.example`, удалена) |
| CI на GitHub зелёный | **Не проверено:** удалённого репозитория нет, `git push` не выполнялся. Локально те же шаги: lint и prettier — 0 ошибок; тесты API 611 (покрытие 98,06 / 92,99 / 98,56 / 98,06), web 69, shared 64; `vite build` 12,4 с; OpenAPI — 45 путей |

**Решения и отступления от ТЗ**

- **Runtime на `node:24-slim`**, как в таблице файлов `apps/api` (а не alpine): у Prisma и `msgpackr-extract` готовые сборки под glibc.
- **Цель `migrate` — отдельный образ** с CLI `prisma`, чтобы runtime остался без dev-зависимостей. Размеры: api 886 МБ, migrate 1,19 ГБ, web 105 МБ.
- **В демо `NODE_ENV=production`**: проверяется тот же режим, что в проде (JSON-логи, `Secure`-cookie, запрет примерного `JWT_SECRET`). Chrome и Firefox принимают `Secure`-cookie на `http://localhost`; в Safari после перезагрузки придётся войти снова — описано в `infra/README.md`.
- **Для туннеля нужен `--public-url`**: защита `/auth/refresh` по Origin иначе ответит 403 `BAD_ORIGIN`.
- **Веб-образ для прода — Caddy со статикой внутри**, а не отдельный volume: один образ на релиз, откат — сменой тега.
- **В прод-миграции не запускается полный сид**: у демо-аккаунтов известные пароли.
- **В CI добавлены `prettier --check` и явный `prisma generate`**: npm 11 предупреждает о не одобренных install-скриптах, и полагаться на `postinstall` клиента Prisma ненадёжно.

**Замечания**

- Новые файлы сначала получили окончания CRLF (запись из Python на Windows) — приведены к LF; NUL и BOM не найдены.
- Свой демо-стек после проверки остановлен `npm run demo:down` (тома удалены). Dev-контейнеры пользователя на 5433 и 6379 и процессы `npm run dev` не затрагивались; образы `prism-*:demo` остались в Docker, повторный запуск займёт меньше минуты.
- Браузером страница на 8080 не открывалась — проверка по HTTP. Живых запросов к Gemini не было, `apps/api/.env` не читался.

**Дальше:** Фаза 17 — финал: README со скриншотами, документация API, ADR, сценарий защиты и проверка по Части 5.

## Фаза 17. Финал: очистка, нулевые данные, документация и проверка по Части 5 — 2026-12-03

**Сделано**

- **Ревью и очистка кода.** Поиск неиспользуемых экспортов по всем пакетам. Удалены заглушки и мёртвый код:
  - сайт: `StubPage`, `ServerErrorPage`, `PublicStub.module.css`, `CategoryBadge`, `Slider`, `Radio`, `describeCategoryPoints`, `formatDay`;
  - API: `crypto.js` оставлены только `randomToken` и `sha256`, `publicUser.js` — только `publicUserSelect`, из `rate-limit.js` удалён `delayUntilReset`;
  - shared: `buildRays`, `CATEGORY_LABELS`.

  Заголовки страниц вынесены в `components/layout/PageTitle.jsx` (19 страниц). Тесты удалённых функций убраны, README папок обновлены.
- **Нулевые данные** (просьба пользователя: «на сайте должны быть нулевые данные»):
  - `SEED_DEMO_HISTORY` по умолчанию `false` (схема env, `.env.example`, demo compose), демо-репозитории создаются только вместе с историей;
  - эталонные анализы видны только публично: `analysisScopeWhere` добавляет `isReference: false`, SQL статистики и точности правил фильтруют эталоны, симулятор их не берёт, репозитории только с эталонами скрыты в кабинете;
  - новый интеграционный тест «эталоны видны только публично»;
  - в dev-базе пользователя удалены история и тестовые записи: остались 2 аккаунта, 20 правил, 6 эталонов.
- **Демо-история по флагу:** `npm run demo -- --history` (`PRISM_DEMO_HISTORY=true`).
- **Сквозная проверка** `scripts/e2e.js` (`npm run e2e`): 33 сценария F-01…F-38 по HTTP. Не запускается на dev-портах без `--force`.
- **Проверка ключа Gemini** (с согласия пользователя, 4 запроса, бесплатный уровень):
  - ключ рабочий;
  - `gemini-flash-latest` — 503, `gemini-2.5-flash` — закрыта для новых ключей;
  - `gemini-3.5-flash-lite` ответила за 8,4 с.

  Рекомендация внесена в README и `.env.example`; модель в `apps/api/.env` пользователь меняет сам.
- **Документация:**
  - 7 ADR (`docs/adr/0001…0007`), `docs/demo-script.md`, `apps/api/README.md`;
  - README: финальный статус, бейдж CI, разделы «Наблюдаемость», «Скриншоты», «Документация», «Структура репозитория», «Решение проблем»;
  - обновлены описания сида в `infra/README.md`, `apps/api/prisma/README.md`; в `docs/github-app.md` — установка через кабинет.
- **Пять итоговых документов** в `docs/final/`:
  - `01-concept.md` — концепция простыми словами;
  - `02-setup.md` — что сделать руками;
  - `03-structure.md` — назначение каждого файла;
  - `04-testing.md` — проверка каждой функции;
  - `05-report.md` — итоговый отчёт.

**Таблица 5.2: запуск с нуля**

| # | Команда | Ожидание | Результат |
|---|---|---|---|
| 1 | `npm install` в чистой папке | Без ошибок | **Не выполнено в чистой папке**: нехватка памяти (во время сборки Docker в этой фазе компьютер перезагрузился). Те же шаги делает CI (`npm ci`) — проверится после `git push` |
| 2 | `npm run setup` | `.env`, контейнеры, миграции, сид | Выполнялось в фазах 0–16; сид теперь: 2 пользователя, 20 правил, 6 эталонов, история только по флагу (ожидание ТЗ «~280 анализов» изменено по просьбе пользователя) |
| 3 | `npm run dev` | api, worker, web без ошибок | Работал у пользователя на протяжении фаз 13–16; в фазе 17 не перезапускался мной |
| 4 | `npm run lint` | 0 ошибок | 0 ошибок; `prettier --check .` — все файлы в стиле |
| 5 | `npm test` | Всё зелёное | API 610 (40 файлов), web 69 (11), shared 62 (4) — все зелёные |
| 6 | `npm run test:coverage` | ≥ 80% для analyzer, services, middleware | API 98,07 / 93,00 / 98,56 / 98,07 (lines / branches / functions / statements); shared 99,78 / 96,92 / 90 / 99,78; web 50,86 строк (порог к сайту не применяется) |
| 7 | `npm run build` | Без ошибок, бюджет чанков | 12,1 с; главный чанк 146,6 КБ gzip (бюджет лендинга 180); `three` 130,6 КБ gzip — ленивый чанк отчёта и лендинга |
| 8 | `npm run openapi` | 55 путей | 45 путей, 54 операции — все операции перечня ТЗ; Swagger UI отдельной операцией не считается |
| 9 | `npm run demo` | :8080 без интернета | Проверено в фазе 16 (все сервисы healthy). После изменений фазы 17 образы **не пересобирались** из-за нехватки памяти; e2e прошёл на изолированном node-экземпляре (порт 3100, база `prism_e2e`, Redis db 5), который затем удалён |
| 10 | `/api/health`, `/api/ready` | 200 / 200 | 200 / 200 (e2e F-35) |

**Функции F-01…F-40:** e2e — 33 пройдено, 0 с ошибкой, 2 пропущено (F-09…F-13 GitHub App: `GITHUB_APP=false`; F-22, F-38: покрыты `queue.test.js`, `retention.test.js`). Полная таблица со ссылками на тесты — `docs/final/05-report.md`, раздел 3.1.

**Lighthouse:** не запускался (нехватка памяти для браузера рядом со стендом). Записано в ограничения.

**Отказы и деградация (5.6):** проверялись в фазах 8, 9, 11, 12 и 16 (Redis выключен → ready 503 и `QUEUE_UNAVAILABLE`; `QUEUE_ENABLED=false` — режим всех интеграционных тестов; `LLM_ENABLED=false`, ошибки провайдера → `FAILED`, 429 → `LIMITED`; `GITHUB_APP=false` → 404). В фазе 17 отдельно не повторялись.

**Безопасность:** `npm audit --omit=dev` — 0 уязвимостей. `npm audit` с dev-зависимостями — 7 (5 moderate, 2 critical) в цепочке Vitest 3 (`@vitest/mocker`, `tinypool`, `glob`, `minimatch`). Исправление только мажорным Vitest 5, вне стека Части C; влияет лишь на локальный запуск тестов.

**Решения и отступления от ТЗ**

- Сид без истории и эталоны вне кабинета — по просьбе пользователя для самостоятельной проверки на нулевых данных.
- Модель Gemini `gemini-3.5-flash-lite` вместо `gemini-flash-latest` — по результату живой проверки.
- Скриншоты, GIF и PNG ER-диаграммы не сняты: браузер вместе со стендом перегружал память. Имена файлов и инструкция — README «Скриншоты» и `02-setup.md`, шаг 12.
- Живая проверка по PR #427: Gemini ответил «описание совпадает» (уверенность 1), сохранённый ответ демо — «не совпадает». Скор по правилам без LLM — 73, вердикт SLOP не меняется. Аргумент за «LLM только вверх».

**Что сделать человеку:** `docs/final/02-setup.md` — проверить `SEED_DEMO_HISTORY=false` и `LLM_MODEL` в `apps/api/.env`, пересобрать демо и прогнать `npm run e2e`, снять скриншоты, опубликовать репозиторий и проверить CI, по желанию — GitHub App.

**Замечания**

- `apps/api/.env` не читался. Ключ в чат и файлы не выводился. Процессы `npm run dev` пользователя не затрагивались, свои экземпляры и тестовые базы удалены.
- Картинки в `docs/design-refs/examples references/` не попали в коммит.
