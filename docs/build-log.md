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
