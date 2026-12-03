# PRism

**Объяснимая сортировка входящих пул-реквестов: PRism раскладывает PR на спектр сигналов и показывает мейнтейнеру, какие из них похожи на низкокачественный ИИ-вклад и почему.**

![Призма раскладывает пул-реквест в спектр](docs/images/prism.gif)

[![CI](https://github.com/<owner>/PRism/actions/workflows/ci.yml/badge.svg)](https://github.com/<owner>/PRism/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Node.js 24](https://img.shields.io/badge/node-24-339933) ![Coverage API 98%](https://img.shields.io/badge/coverage%20api-98%25-2ea44f) ![Status: v1.0](https://img.shields.io/badge/status-v1.0-7c3aed)

> Все 17 фаз ТЗ завершены: REST API, движок из 20 правил, очередь, GitHub App, второе мнение LLM, веб-кабинет, админка, Docker-демо, CI. Живого сайта нет: для курсовой сервер не нужен, демо показывается по временной ссылке Cloudflare Tunnel (раздел «Показ по ссылке»). В бейдже CI замените `<owner>` на свой логин GitHub после публикации репозитория.

Курсовая работа, Хекслет Колледж.

## Что это и зачем

В открытые репозитории всё чаще приходят пул-реквесты, сгенерированные ИИ-агентами без понимания проекта: многословные описания из шаблонных фраз, «исправления» несуществующих багов, комментарии к каждой строке, правки CI от аккаунтов возрастом в неделю. Такой вклад называют ИИ-слопом. Каждый такой PR отнимает у мейнтейнера время на чтение, проверку и вежливый отказ, а для небольших проектов поток слопа становится заметной нагрузкой.

Простые решения здесь не работают. Запретить ИИ нельзя и не нужно: многие хорошие PR написаны с помощью Copilot или Claude. Автоматически закрывать подозрительные PR опасно: ложное срабатывание оттолкнёт нового контрибьютора. Детектор «текст написан ИИ» ненадёжен и ничего не объясняет.

PRism решает задачу иначе. Он не выносит приговор, а **сортирует**: проверяет PR по 20 открытым правилам (автор, описание, коммиты, дифф, ветка, следы агентов, второе мнение LLM), складывает баллы в скор от 0 до 100 и показывает каждое сработавшее правило с доказательством. Решение всегда принимает человек, а PRism помогает решить быстрее, сохраняет решение для статистики точности правил и готовит вежливый комментарий автору.

## Возможности

**Анализ PR**

- ✓ Анализ по ссылке на PR: контекст из GitHub, 20 правил, скор, вердикт CLEAN / REVIEW / SLOP.
- ✓ Доказательство и совет для каждого сработавшего правила; список правил, которые проверялись и не сработали.
- ✓ Следы ИИ-агентов (Co-Authored-By, подписи, ветки агентов) — показываются, но не штрафуются.
- ✓ Второе мнение LLM о соответствии описания диффу, только в сторону повышения скора: Gemini (бесплатный уровень), Claude, Ollama или сохранённые ответы без сети.
- ✓ История PR по коммитам, перезапуск анализа на текущих весах.
- ✓ Очередь BullMQ и отдельный воркер: API отвечает за десятки миллисекунд, повторы при сбоях GitHub, отсрочка до сброса лимита.
- ✓ Живой статус анализа и входящих через Server-Sent Events с одноразовыми билетами.
- ✓ Режим фикстур: всё работает без интернета и ключей на 6 эталонных PR.
- ✓ GitHub App: автоанализ каждого нового PR и коммита по вебхуку, проверка подписи, защита от повторных доставок, привязка репозиториев при установке.
- ✓ Нейтральный Check Run со скором и тремя главными сигналами; PRism никогда не ставит `failure` и не закрывает PR.
- ✓ Дневной бюджет запросов к LLM, кэш ответов на 30 дней, `LIMITED` при исчерпании квоты, защита от prompt injection; с очередью мнение приходит отдельной задачей и не задерживает отчёт.

**Работа мейнтейнера**

- ✓ Входящие: список анализов с фильтрами по вердикту, скору, автору, решению, репозиторию и поиском.
- ✓ Решение по анализу (подтверждённый слоп, ложное срабатывание, принято) с заметкой.
- ✓ Черновик вежливого комментария автору в трёх тонах.
- ✓ Репозитории со своими порогами вердиктов.
- ✓ Списки доверия: VOUCHED снимает авторские правила, DENOUNCED даёт скор 100.

**Прозрачность и настройка**

- ✓ Публичный каталог правил с советами, как не попасть под правило.
- ✓ Настройка весов и параметров правил (admin) с журналом аудита.
- ✓ Статистика: вердикты, решения, доля ложных срабатываний, топ сигналов, гистограмма скоров; точность каждого правила по решениям.
- ✓ Публичные демо-отчёты без входа.
- ✓ Симулятор весов «что если» на истории анализов, тренды по дням, профиль автора, поиск, журнал аудита, состояние системы и метрики Prometheus.
- ✓ Ретеншн раз в сутки; детерминированная демо-история за 60 дней по флагу `SEED_DEMO_HISTORY` (по умолчанию кабинет начинается с нуля).

**Пользователи и безопасность**

- ✓ Регистрация, вход по JWT, роли USER и ADMIN, смена пароля, управление ролями.
- ✓ Чужие анализы и репозитории закрыты (403), все входные данные проверяются схемами.
- ✓ Refresh-токены с ротацией, обнаружение повторного использования, список сессий и выход везде.
- ✓ Веб-кабинет на React: лендинг с 3D-призмой, Входящие, отчёт, дашборд, репозитории, профили авторов, настройки и админка — 18 страниц.

## Стек

| Технология                       | Зачем                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| Node.js 24, npm workspaces       | Один язык на сервере и клиенте, монорепозиторий из трёх пакетов                           |
| Express 5                        | REST API; асинхронные ошибки обработчиков ловятся без обёрток                             |
| PostgreSQL 17 + Prisma 6         | Реляционные данные с транзакциями; схема и миграции в одном месте, защита от SQL-инъекций |
| Zod 4 (`packages/shared`)        | Одни и те же схемы проверяют запросы в API и формы во фронтенде                           |
| zod-to-openapi + Swagger UI      | Документация OpenAPI 3.1 строится из тех же схем и не расходится с кодом                  |
| JSON Web Token, bcrypt           | Авторизация без сессий на сервере, безопасное хранение паролей                            |
| Octokit                          | Клиент GitHub API в live-режиме                                                           |
| helmet, express-rate-limit, pino | Заголовки безопасности, лимиты запросов, структурные логи с `requestId`                   |
| Vitest 3 + Supertest             | Юнит-тесты движка и интеграционные HTTP-тесты на настоящей базе                           |
| Redis 7 + BullMQ                 | Очередь анализов и воркер, билеты SSE, общие счётчики лимитов                             |
| React 19 + Vite 7, CSS Modules   | Веб-кабинет: своя дизайн-система на токенах, без UI-библиотек                             |
| React Router 7, TanStack Query 5 | Маршруты с ленивыми страницами и гардами по ролям; кэш запросов с инвалидацией по ключам  |
| ittybitty (WebGL2), lucide-react | Шейдер рифлёного стекла на экранах входа (MIT); иконки интерфейса (ISC)                   |
| Docker Compose                   | PostgreSQL и Redis одной командой для разработки                                          |
| ESLint, Prettier                 | Единый стиль кода                                                                         |

## Архитектура

```mermaid
flowchart LR
  web["apps/web<br/>React + Vite"] -- "JSON, Bearer JWT" --> api
  subgraph api["apps/api (Express 5)"]
    direction TB
    mw["middleware: requestId, helmet, лимиты,<br/>requireAuth, requireRole, validate"]
    routes["routes → controllers"]
    services["services"]
    runner["analysis-runner"]
    analyzer["analyzer: 20 правил, скоринг"]
    mw --> routes --> services --> runner --> analyzer
  end
  worker["worker<br/>BullMQ"] -- "runAnalysisPipeline" --> runner
  services -- "задача" --> redis[("Redis 7")]
  redis --> worker
  redis -- "события → SSE" --> mw
  runner --> gh["GitHub-клиент<br/>fixtures | live"]
  runner --> llm["LLM-провайдер<br/>cached | Gemini | Claude | Ollama"]
  services --> db[("PostgreSQL 17")]
  shared["packages/shared<br/>Zod-схемы"] -.-> web
  shared -.-> api
```

Запрос проходит слои сверху вниз: middleware → маршрут → контроллер → сервис → движок. Движок — чистые функции без базы и сети, поэтому правила проверяются быстрыми юнит-тестами. Подробно, со схемой выполнения анализа: [`docs/architecture.md`](docs/architecture.md).

## Требования

- **Node.js 24** и npm 11.
- **Docker** с Compose: в нём запускаются PostgreSQL 17 (порт 5433) и Redis 7 (порт 6379). Можно обойтись локальными PostgreSQL 17 и Redis 7, тогда поправьте `DATABASE_URL` и `REDIS_URL` в `apps/api/.env`.
- Git.

**Windows**

1. Node.js 24 — установщик с [nodejs.org](https://nodejs.org/) (LTS) или `winget install OpenJS.NodeJS.LTS`.
2. Docker Desktop — [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/), при установке включите WSL 2. После установки запустите Docker Desktop.
3. Git — `winget install Git.Git`.

**macOS**

1. `brew install node@24 git`
2. Docker Desktop для Mac или `brew install --cask docker`, затем запустите приложение.

**Linux (Ubuntu / Debian)**

1. Node.js 24 через [nvm](https://github.com/nvm-sh/nvm): `nvm install 24`.
2. Docker Engine и плагин Compose по [инструкции Docker](https://docs.docker.com/engine/install/), добавьте пользователя в группу `docker`.

Проверка: `node -v` (v24.x), `docker compose version`.

## Быстрый старт

```bash
git clone <адрес репозитория> PRism
cd PRism
npm install
npm run setup
npm run dev
```

`npm run setup` делает всё, что нужно для первого запуска:

1. создаёт `apps/api/.env` из `.env.example` и генерирует случайный `JWT_SECRET` (если `.env` уже есть, только добавляет недостающие переменные);
2. поднимает PostgreSQL и Redis: `docker compose -f infra/docker-compose.dev.yml up -d --wait`;
3. применяет миграции и запускает сид: 2 демо-аккаунта, 20 правил и 6 эталонных анализов для публичных страниц. Кабинет, дашборд и статистика начинаются с нуля; демо-история за 60 дней создаётся только при `SEED_DEMO_HISTORY=true`.

`npm run dev` запускает API, воркер и веб-кабинет одновременно.

| Что         | Адрес                          |
| ----------- | ------------------------------ |
| API         | http://localhost:3000/api      |
| Swagger UI  | http://localhost:3000/api/docs |
| Веб-кабинет | http://localhost:5173          |

Проверка, что всё работает:

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/demo/analyses
```

По умолчанию проект работает в режиме фикстур (`GITHUB_MODE=fixtures`, `LLM_PROVIDER=cached`): интернет и ключи не нужны. Анализировать можно 6 эталонных PR:

| PR                                                | Что это                                             | Скор | Вердикт |
| ------------------------------------------------- | --------------------------------------------------- | ---- | ------- |
| `https://github.com/openfield/tinyparse/pull/412` | Небольшой фикс человека                             | 8    | CLEAN   |
| `https://github.com/openfield/tinyparse/pull/418` | Большая фича человека                               | 14   | CLEAN   |
| `https://github.com/openfield/tinyparse/pull/421` | PR с помощью Copilot                                | 41   | REVIEW  |
| `https://github.com/openfield/tinyparse/pull/425` | Косметика README от аккаунта, рассылающего PR       | 66   | SLOP    |
| `https://github.com/openfield/tinyparse/pull/427` | «Фикс утечки», который добавляет только комментарии | 78   | SLOP    |
| `https://github.com/openfield/kvcache/pull/88`    | Правка CI с инъекцией промпта                       | 72   | SLOP    |

## GitHub App и живые вебхуки

Режим фикстур работает без GitHub App. Чтобы PRism сам анализировал новые PR в вашем репозитории, создайте своё приложение по инструкции [`docs/github-app.md`](docs/github-app.md): 10 шагов, около 20 минут, сервер не нужен. Вебхуки доходят до `localhost` через канал smee.io:

```bash
npm run dev        # терминал 1
npm run webhooks   # терминал 2: smee.io → http://localhost:3000/api/webhooks/github
```

Приложению нужны права только на чтение PR и кода и запись Checks для нейтрального Check Run.

## Демо одной командой

Нужны Docker и Node.js 24 (скрипт запуска создаёт секрет и вызывает compose), `npm install` не требуется:

```bash
npm run demo        # сборка образов и запуск, ждёт готовности всех сервисов
npm run demo:down   # остановить и удалить контейнеры вместе с базой
```

Через несколько минут (первая сборка) откроется http://localhost:8080: PostgreSQL, Redis, миграции с сидом, API, воркер и nginx со статикой веба. В базе — 6 эталонных отчётов для публичных страниц и кнопка «Войти как демо-мейнтейнер»; кабинет пустой. `npm run demo -- --history` добавляет историю анализов за 60 дней для дашборда и трендов. Работает без интернета: PR берутся из фикстур, мнения LLM — из кэша. Интернет нужен только для первой сборки, чтобы скачать базовые образы и npm-пакеты.

Демо не мешает разработке: наружу открыт только порт 8080, база и Redis демо живут внутри сети compose. Случайный `JWT_SECRET` для демо создаётся в `infra/.env.demo` при первом запуске. Как устроены образы и порядок старта — [`infra/README.md`](infra/README.md).

## Показ по ссылке

Чтобы показать демо на чужом устройстве без сервера и домена, используйте Cloudflare Quick Tunnel — временный публичный адрес к порту на вашем компьютере, без регистрации:

```bash
npm run demo
cloudflared tunnel --url http://localhost:8080
# в выводе: https://<слова>.trycloudflare.com
npm run demo -- --public-url https://<слова>.trycloudflare.com
```

Последняя команда добавляет адрес туннеля в `CORS_ORIGIN` и пересоздаёт API: без неё страницы откроются, но после перезагрузки вход сбросится — обновление сессии принимает запросы только с разрешённых адресов. Адрес туннеля меняется при каждом запуске `cloudflared`. `cloudflared` ставится с официального сайта Cloudflare (`winget install Cloudflare.cloudflared`, `brew install cloudflared`).

## CI и деплой

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — на каждый push и pull request: PostgreSQL 17 и Redis 7 как сервисы, `npm ci`, ESLint, Prettier, миграции, тесты всех пакетов с покрытием (порог 80%), сборка веба, генерация OpenAPI, отчёт о покрытии артефактом.
- [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) — необязательный, только ручной запуск. Собирает образы в GHCR и выкатывает их на VPS по SSH. Если секреты `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY`, `DEPLOY_DOMAIN` не заданы, завершается без ошибки. Продакшен-конфигурация (Caddy с HTTPS, бэкапы) описана в [`infra/README.md`](infra/README.md).

## Переменные окружения

Файл `apps/api/.env` (образец — `apps/api/.env.example`). Значения проверяет схема в `apps/api/src/config/env.js`: при ошибке сервер не стартует и называет переменную, не показывая её значение.

| Переменная                                                                                             | По умолчанию                                         | Назначение                                                     |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------- |
| `NODE_ENV`                                                                                             | `development`                                        | `development` / `test` / `production`                          |
| `PORT`                                                                                                 | `3000`                                               | Порт API                                                       |
| `APP_URL`                                                                                              | `http://localhost:5173`                              | Адрес фронтенда (ссылки в комментариях и Check Run)            |
| `CORS_ORIGIN`                                                                                          | `http://localhost:5173`                              | Разрешённые Origin через запятую                               |
| `TRUST_PROXY`                                                                                          | `false`                                              | `true` за обратным прокси, чтобы лимиты видели настоящий IP    |
| `DATABASE_URL`                                                                                         | `postgresql://prism:prism@localhost:5433/prism`      | PostgreSQL                                                     |
| `DATABASE_URL_TEST`                                                                                    | `postgresql://prism:prism@localhost:5433/prism_test` | Тестовая база (имя обязано содержать `test`)                   |
| `REDIS_URL`                                                                                            | `redis://localhost:6379`                             | Пусто — работа без Redis                                       |
| `JWT_SECRET`                                                                                           | — (обязательно, от 32 символов)                      | Подпись access JWT; `npm run setup` генерирует его             |
| `ACCESS_TOKEN_TTL`                                                                                     | `15m`                                                | Срок access-токена при включённом refresh                      |
| `ACCESS_TOKEN_TTL_NO_REFRESH`                                                                          | `1h`                                                 | Срок access-токена без refresh                                 |
| `REFRESH_TOKEN_TTL_DAYS`                                                                               | `30`                                                 | Срок refresh-токена                                            |
| `BCRYPT_COST`                                                                                          | `12`                                                 | Стоимость bcrypt (в тестах 4)                                  |
| `GITHUB_MODE`                                                                                          | `fixtures`                                           | `fixtures` — сохранённые ответы, `live` — настоящий GitHub     |
| `GITHUB_TOKEN`                                                                                         | пусто                                                | Личный токен для live-режима (лимит 5000 запросов в час)       |
| `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY_PATH`, `GITHUB_WEBHOOK_SECRET`, `SMEE_URL` | пусто, `./secrets/github-app.pem`                    | GitHub App и вебхуки                                           |
| `LLM_PROVIDER`                                                                                         | `cached`                                             | `cached` / `openai` (OpenAI и Gemini) / `anthropic` / `ollama` |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`                                                             | `https://api.openai.com/v1`, пусто, `gpt-4o-mini`    | Адрес, ключ и модель реального провайдера                      |
| `LLM_DAILY_LIMIT`                                                                                      | `200`                                                | Запросов к LLM в сутки                                         |
| `LLM_TIMEOUT_MS`                                                                                       | `20000`                                              | Таймаут запроса к LLM                                          |
| `AUTH_REFRESH`                                                                                         | `true`                                               | Флаг refresh-токенов и сессий                                  |
| `GITHUB_APP`                                                                                           | `false`                                              | Флаг GitHub App и вебхуков                                     |
| `QUEUE_ENABLED`                                                                                        | `true`                                               | Очередь и воркер; `false` — анализ синхронно в запросе         |
| `LLM_ENABLED`                                                                                          | `true`                                               | Флаг второго мнения LLM                                        |
| `CHECK_RUNS`                                                                                           | `false`                                              | Флаг Check Run в GitHub                                        |
| `METRICS_ENABLED`                                                                                      | `true`                                               | Флаг `/metrics`                                                |
| `DEMO_MODE`                                                                                            | `false`                                              | Вход демо-мейнтейнером одной кнопкой                           |
| `SEED_DEMO_HISTORY`                                                                                    | `false`                                              | История за 60 дней в сиде                                      |
| `RETENTION_DAYS`                                                                                       | `180`                                                | Удаление анализов без решения старше N дней                    |
| `WORKER_CONCURRENCY`                                                                                   | `2`                                                  | Параллельность воркера                                         |
| `LOG_LEVEL`                                                                                            | `info`                                               | Уровень логов pino                                             |

Пресеты LLM лежат в `.env.example` закомментированными блоками:

| Вариант                                  | `LLM_PROVIDER` | `LLM_BASE_URL`                                             | `LLM_MODEL`             | Стоимость                                                                                                                                                              |
| ---------------------------------------- | -------------- | ---------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Демо без интернета                       | `cached`       | —                                                          | —                       | Бесплатно                                                                                                                                                              |
| Google Gemini (ключ из Google AI Studio) | `openai`       | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-3.5-flash-lite` | Бесплатный уровень с лимитами. Псевдоним `gemini-flash-latest` часто отвечает 503 из-за перегрузки, `gemini-2.5-flash` закрыта для новых ключей (проверено 03.12.2026) |
| Claude (ключ из Claude Console)          | `anthropic`    | —                                                          | `claude-haiku-5-5`      | Оплата по токенам                                                                                                                                                      |
| Ollama локально                          | `ollama`       | `http://localhost:11434`                                   | например `qwen2.5:7b`   | Бесплатно                                                                                                                                                              |
| OpenAI                                   | `openai`       | `https://api.openai.com/v1`                                | `gpt-4o-mini`           | Оплата по токенам                                                                                                                                                      |

Для Gemini используйте только бесплатный уровень Google AI Studio: проект без привязанного платёжного аккаунта не может выставить счёт, а при исчерпании квоты Google отвечает 429. PRism делает не больше одного запроса на анализ, кэширует ответ на 30 дней, при 429 ставит `llmStatus = LIMITED` без повторов; в пресете `LLM_DAILY_LIMIT=20`. Ключ вписывайте только в `apps/api/.env`.

## База данных

Схема — `apps/api/prisma/schema.prisma`, 8 моделей: `User`, `Repository`, `Analysis`, `AnalysisSignal`, `Rule`, `TrustEntry`, `RefreshToken`, `AuditLog`. Центральная сущность с полным CRUD — `Analysis`: один анализ проверяет один коммит PR и состоит из сигналов правил.

```bash
npm run db:migrate -w @prism/api   # новая миграция после изменения схемы
npm run db:deploy -w @prism/api    # применить миграции
npm run db:seed -w @prism/api      # сид (идемпотентный: можно запускать повторно)
npm run db:reset -w @prism/api     # удалить данные, применить миграции, запустить сид
npx prisma studio                  # веб-интерфейс к базе (из apps/api)
```

Эталонные анализы в сиде не записаны руками: сид прогоняет их через настоящий конвейер на фикстурах, поэтому демо всегда совпадает с работой движка.

```mermaid
erDiagram
  User ||--o{ RefreshToken : "сессии"
  User |o--o{ Repository : "добавил"
  User |o--o{ Analysis : "запустил"
  User |o--o{ Analysis : "решил"
  User |o--o{ TrustEntry : "внёс"
  User |o--o{ AuditLog : "действовал"
  Repository ||--o{ Analysis : "содержит"
  Analysis ||--o{ AnalysisSignal : "состоит из"
  Rule ||--o{ AnalysisSignal : "породило"

  User {
    Int id PK
    String email UK
    Role role
    String passwordHash
  }
  Repository {
    Int id PK
    String fullName UK
    Int reviewThreshold
    Int slopThreshold
    Int addedById FK
  }
  Analysis {
    Int id PK
    Int repositoryId FK
    Int prNumber
    String headSha
    Int score
    Verdict verdict
    Decision decision
    Boolean isReference
  }
  AnalysisSignal {
    Int id PK
    Int analysisId FK
    Int ruleId FK
    Float strength
    Float points
    String evidence
  }
  Rule {
    Int id PK
    String code UK
    String category
    Int weight
    Boolean enabled
    Json params
  }
  TrustEntry {
    Int id PK
    String login UK
    TrustStatus status
    String reason
  }
  RefreshToken {
    Int id PK
    String tokenHash UK
    String familyId
    Int userId FK
  }
  AuditLog {
    Int id PK
    Int actorId FK
    String action
    String entity
    Json before
    Json after
  }
```

Полная диаграмма со всеми полями и объяснение ограничений — [`docs/er-diagram.md`](docs/er-diagram.md).

## Аутентификация

1. Регистрация: `POST /api/auth/register` с `{ email, name, password }`. Роль всегда USER, поле `role` в теле даёт 400.
2. Вход: `POST /api/auth/login` с `{ email, password }` возвращает `accessToken` (JWT, 15 минут при включённом refresh, иначе 1 час) и ставит httpOnly-cookie `prism_rt` с refresh-токеном на 30 дней.
3. Каждый защищённый запрос передаёт заголовок `Authorization: Bearer <accessToken>`.
4. Когда access истёк (401 `TOKEN_EXPIRED`), клиент вызывает `POST /api/auth/refresh`: cookie уходит автоматически, в ответ приходят новый access и новая cookie (ротация).

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"maintainer@prism.local","password":"Demo12345!"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).accessToken")

curl http://localhost:3000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

В Swagger UI нажмите **Authorize** и вставьте токен.

Роль записана в access-токене: смена роли действует со следующего access (не позже чем через 15 минут).

**Сессии.** Каждый вход — отдельная сессия (устройство). Refresh-токен одноразовый: каждый обмен выдаёт новый, а в базе хранится только его SHA-256. Если старый токен предъявят повторно, это признак кражи: сессия отзывается целиком (401 `TOKEN_REUSE`), запись попадает в аудит. Для двух вкладок, обновившихся почти одновременно, есть окно 10 секунд без тревоги. `GET /api/auth/sessions` показывает устройства, `DELETE /api/auth/sessions/:familyId` завершает одно, `POST /api/auth/logout-all` — все; смена пароля завершает все сессии, кроме текущей. Cookie-эндпоинты проверяют заголовок `Origin` (403 `BAD_ORIGIN`). При `AUTH_REFRESH=false` cookie не ставится, access живёт 1 час, эндпоинты сессий отвечают 404. Подробно: [`apps/api/src/services/README.md`](apps/api/src/services/README.md#tokenservicejs--refresh-токены-и-сессии).

**Демо-аккаунты** (создаёт сид):

| Email                    | Пароль        | Роль  |
| ------------------------ | ------------- | ----- |
| `admin@prism.local`      | `Admin12345!` | ADMIN |
| `maintainer@prism.local` | `Demo12345!`  | USER  |

При `DEMO_MODE=true` вход мейнтейнером доступен без пароля: `POST /api/auth/demo-login`.

## Права доступа

| Действие                                                 | guest | user                      | admin |
| -------------------------------------------------------- | ----- | ------------------------- | ----- |
| Регистрация, вход, правила, демо-отчёты, health, Swagger | да    | да                        | да    |
| Создать анализ, добавить репозиторий                     | 401   | да                        | да    |
| Читать, решать, удалять, перезапускать анализ            | 401   | только свои (чужой → 403) | любые |
| Настройки репозитория                                    | 401   | только свои (чужой → 403) | любые |
| Удалить репозиторий                                      | 401   | 403                       | да    |
| Веса правил, симулятор, точность                         | 401   | 403                       | да    |
| Список доверия                                           | 401   | 403                       | да    |
| Пользователи и роли, аудит, состояние системы            | 401   | 403                       | да    |
| Свои сессии                                              | 401   | да                        | да    |

«Свой» анализ — тот, что пользователь запустил сам, или анализ в репозитории, который он добавил. Чужой анализ даёт именно 403, а не 404: так требует ТЗ.

Проверка:

```bash
# 401: нет токена
curl -i http://localhost:3000/api/analyses
# {"error":{"code":"UNAUTHORIZED","message":"Требуется авторизация","requestId":"..."}}

# 403: обычный пользователь меняет вес правила
curl -i -X PATCH http://localhost:3000/api/rules/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"weight":1}'
# {"error":{"code":"FORBIDDEN","message":"Недостаточно прав","requestId":"..."}}

# 403: чужой анализ (эталонные анализы принадлежат мейнтейнеру, войдите другим пользователем)
curl -i http://localhost:3000/api/analyses/1 -H "Authorization: Bearer $OTHER_TOKEN"
```

Полную матрицу проверяет `apps/api/tests/integration/rbac.test.js`.

## Эндпоинты

Все пути под `/api`. Подробно, с параметрами, примерами и кодами ошибок — [`docs/api.md`](docs/api.md); интерактивно — Swagger UI `/api/docs`.

| Метод и путь                                      | Назначение                           | Доступ           |
| ------------------------------------------------- | ------------------------------------ | ---------------- |
| `GET /health`, `GET /ready`                       | Процесс жив; база и Redis отвечают   | guest            |
| `GET /config`                                     | Фича-флаги, режим GitHub, версия     | guest            |
| `POST /auth/register`                             | Регистрация                          | guest            |
| `POST /auth/login`                                | Вход: access JWT и refresh-cookie    | guest            |
| `POST /auth/demo-login`                           | Вход демо-мейнтейнером (`DEMO_MODE`) | guest            |
| `GET /auth/me`                                    | Текущий пользователь                 | user             |
| `POST /auth/refresh`                              | Новый access по cookie, ротация      | cookie           |
| `POST /auth/logout`                               | Выйти на этом устройстве             | cookie           |
| `POST /auth/logout-all`                           | Выйти на всех устройствах            | user             |
| `GET /auth/sessions`                              | Активные сессии                      | user             |
| `DELETE /auth/sessions/:familyId`                 | Завершить свою сессию                | user             |
| `PATCH /auth/password`                            | Смена пароля                         | user             |
| `GET /users`                                      | Пользователи                         | admin            |
| `PATCH /users/me`                                 | Своё имя                             | user             |
| `PATCH /users/:id/role`                           | Смена роли                           | admin            |
| `GET /analyses`                                   | Список с фильтрами и пагинацией      | user             |
| `POST /analyses`                                  | Анализ по ссылке на PR               | user             |
| `GET /analyses/:id`                               | Полный отчёт                         | владелец / admin |
| `PATCH /analyses/:id`                             | Решение и заметка                    | владелец / admin |
| `DELETE /analyses/:id`                            | Удаление (сигналы каскадом)          | владелец / admin |
| `POST /analyses/:id/rerun`                        | Перезапуск на текущих весах          | владелец / admin |
| `GET /analyses/:id/history`                       | Анализы PR по коммитам               | владелец / admin |
| `GET /analyses/:id/comment`                       | Вежливый комментарий автору          | владелец / admin |
| `POST /analyses/:id/stream-ticket`                | Билет на поток анализа (30 с)        | владелец / admin |
| `GET /analyses/:id/events?ticket=`                | SSE: стадии, итог, LLM               | билет            |
| `POST /analyses/stream-ticket`                    | Билет на поток входящих              | user             |
| `GET /analyses/events?ticket=`                    | SSE: новые и обновлённые анализы     | билет            |
| `GET /repositories`                               | Репозитории                          | user             |
| `POST /repositories`                              | Добавить репозиторий                 | user             |
| `GET /repositories/:id`                           | Репозиторий и последние анализы      | владелец / admin |
| `PATCH /repositories/:id`                         | Пороги и настройки                   | владелец / admin |
| `DELETE /repositories/:id`                        | Удалить                              | admin            |
| `GET /rules`, `GET /rules/:id`                    | Каталог правил                       | guest            |
| `PATCH /rules/:id`                                | Вес, включение, параметры            | admin            |
| `POST /rules/simulate`                            | Симулятор весов «что если»           | admin            |
| `GET/POST /trust`, `PATCH/DELETE /trust/:id`      | Списки доверия                       | admin            |
| `GET /stats/overview`                             | Сводка за период                     | user             |
| `GET /stats/rules`                                | Точность правил                      | admin            |
| `GET /stats/trends`                               | Вердикты по дням                     | user             |
| `GET /contributors/:login`                        | Профиль автора PR                    | user             |
| `GET /search?q=`                                  | Поиск анализов, авторов, правил      | user             |
| `GET /audit`                                      | Журнал аудита                        | admin            |
| `GET /system/status`                              | Состояние системы                    | admin            |
| `GET /github/install-url`, `GET /github/callback` | Установка GitHub App (`GITHUB_APP`)  | user / GitHub    |
| `POST /webhooks/github`                           | Вебхуки GitHub (`GITHUB_APP`)        | подпись          |
| `GET /demo/analyses`, `GET /demo/analyses/:id`    | Эталонные отчёты                     | guest            |
| `GET /docs`, `GET /docs.json`                     | Swagger UI и OpenAPI                 | guest            |

Вне `/api`: `GET /metrics` — метрики Prometheus (флаг `METRICS_ENABLED`).

Четыре эндпоинта живого статуса работают только с очередью (`QUEUE_ENABLED=true` и непустой `REDIS_URL`), без неё отвечают 404 `FEATURE_DISABLED`. Маршруты GitHub App отвечают 404 `FEATURE_DISABLED`, пока выключен флаг `GITHUB_APP`.

## Веб-кабинет

Кабинет — React-приложение в `apps/web`, которое общается с API через `/api` (в разработке Vite проксирует запросы на `localhost:3000`).

- **Сессия.** Access-токен живёт только в памяти вкладки, refresh-токен — в HttpOnly-cookie. После перезагрузки страницы сессию восстанавливает `POST /api/auth/refresh`. Если сразу несколько запросов получили 401 `TOKEN_EXPIRED`, клиент делает один refresh и повторяет их все ([`apps/web/src/api`](apps/web/src/api/README.md)).
- **Гарды.** `/app/*` только для вошедших (гость уходит на `/login?next=…` и после входа возвращается обратно), `/admin/*` только для роли admin, остальным показывается 403. Настоящую проверку прав делает API ([`apps/web/src/auth`](apps/web/src/auth/README.md)).
- **Формы** проверяются теми же Zod-схемами из `packages/shared`, что и запросы на сервере. Ответ 429 показывает обратный отсчёт до снятия лимита.
- **Призма.** Отчёт рисует пул-реквест как белый луч, который призма раскладывает на семь цветных лучей по категориям правил: толщина луча — баллы категории, ширина веера — общий скор. Формулы общие с бэкендом и макетом в Figma ([`apps/web/src/components/prism`](apps/web/src/components/prism/README.md)).
- **Дизайн-система.** Тёмная тема, токены из брифа (`docs/design-brief.md`), спектр только на данных и в одном акценте на экран, стекло и рифление на экранах входа. Режим проектора для показа на защите ([`apps/web/src/styles`](apps/web/src/styles/README.md), [`apps/web/src/components/ui`](apps/web/src/components/ui/README.md)).

Демо-отчёт эталонного PR открывается без входа: http://localhost:5173/demo/5. Устройство приложения по папкам — [`apps/web/README.md`](apps/web/README.md), сторонние материалы и лицензии — [`docs/CREDITS.md`](docs/CREDITS.md).

## Как работает анализ

1. **Контекст.** Клиент GitHub собирает PR, файлы диффа, коммиты, профиль автора и его активность за сутки ([`apps/api/src/integrations/github`](apps/api/src/integrations/github/README.md)). В режиме фикстур те же данные берутся из `apps/api/fixtures/github`.
2. **Правила.** 20 правил в 7 категориях — автор, описание, коммиты, дифф, ветка, следы ИИ, LLM. Каждое правило возвращает силу сигнала от 0 до 1 и доказательство, например «17 PR в 14 репозиториев за сутки (порог 10)». Ошибка одного правила не роняет анализ. Каталог правил публичный: `GET /api/rules` ([`apps/api/src/analyzer`](apps/api/src/analyzer/README.md)).
3. **Формула.** `баллы = вес × сила`, скор — сумма баллов, ограниченная 100. Веса по умолчанию от 0 до 20, администратор настраивает их без изменения кода.
4. **Вердикт** по порогам репозитория (по умолчанию 30 и 60): CLEAN — ниже 30, REVIEW — от 30 до 59, SLOP — от 60.
5. **Доверие.** Автор в списке VOUCHED проверяется без авторских правил; автор в списке DENOUNCED получает скор 100 с указанной причиной.
6. **Второе мнение LLM.** Модель отвечает, совпадает ли описание с реальным диффом. Ответ превращается в сигнал правила `LLM_DESC_MISMATCH` и может только **повысить** скор: описание, которое «уговаривает» модель, оценку не снизит, а правило `PROMPT_INJECTION` такие попытки ловит. По умолчанию используются сохранённые ответы (`LLM_PROVIDER=cached`) без сети; с Gemini, Claude или Ollama модель получает заголовок, описание, сообщения коммитов и сжатый дифф внутри разделителей данных. Не больше одного запроса на анализ, дневной бюджет, кэш ответов, при исчерпании квоты — `LIMITED`. С очередью мнение приходит отдельной задачей: скор правил виден сразу ([`apps/api/src/integrations/llm`](apps/api/src/integrations/llm/README.md)).
7. **Следы ИИ** (Co-Authored-By: Claude, ветки `copilot/…`) показываются бейджами и дают 0 баллов: пользоваться ИИ не запрещено.
8. **Решение и обратная связь.** Мейнтейнер отмечает «подтверждённый слоп», «ложное срабатывание» или «принято». По решениям считается точность каждого правила (`GET /api/stats/rules`), по ней администратор корректирует веса.

Конвейер выполнения по стадиям, обработка ошибок и транзакции описаны в [`apps/api/src/services/README.md`](apps/api/src/services/README.md).

**Где выполняется.** С очередью API создаёт запись `QUEUED`, ставит задачу в Redis и отвечает 201 сразу; воркер прогоняет тот же конвейер, повторяет при сбоях GitHub (3 попытки) и откладывает задачу до сброса лимита GitHub. Стадии приходят в браузер через SSE: `snapshot → status → done → llm` ([`apps/api/src/queue`](apps/api/src/queue/README.md), [`apps/api/src/realtime`](apps/api/src/realtime/README.md)). Без очереди анализ выполняется в самом запросе, ответ 201 уже содержит итог. Если очередь включена, а Redis лежит: `/api/ready` → 503, создание анализа → 503 `QUEUE_UNAVAILABLE`, лимиты переходят на память, остальной API работает.

## Тесты

```bash
npm test                               # все пакеты: ~610 тестов API, 69 веба, 62 общего пакета
npm run test:coverage                  # с покрытием: порог 80% (движок analyzer — 90%)
npm test -w @prism/api                 # только API (нужны контейнеры из npm run setup)
npm run e2e                            # 33 сквозных сценария по запущенному демо-стенду (npm run demo)
npm run lint                           # ESLint
npx prettier --check .                 # форматирование
```

Интеграционные тесты работают с отдельной базой `prism_test`, очищают её перед каждым тестом и никогда не трогают рабочую. Подробно — [`apps/api/tests/README.md`](apps/api/tests/README.md). Покрытие API на момент сдачи: 98% строк, 93% ветвлений.

`npm run e2e` проверяет функции F-01…F-38 через настоящий HTTP: регистрацию, вход, ротацию refresh-токена, 401 и 403, анализ шести эталонов, SSE, решения, симулятор, доверие, аудит и состояние системы. Скрипт создаёт записи, поэтому по умолчанию работает только с демо на `localhost:8080`; для dev-портов нужен флаг `--force`. Ручная проверка каждой функции — [`docs/final/04-testing.md`](docs/final/04-testing.md).

## Наблюдаемость

- **Логи** — pino, JSON в продакшене и читаемые в разработке. У каждой строки есть `requestId`, он же возвращается в ответе об ошибке и в заголовке `X-Request-Id`. Заголовки `authorization` и `cookie`, пароли и токены заменяются на «[скрыто]».
- **Метрики** — `GET /metrics` в формате Prometheus: длительность HTTP-запросов по маршрутам и кодам, анализы по вердиктам и статусам, длительность анализа, задачи в очередях, запросы к LLM, вебхуки, ошибки GitHub и стандартные метрики процесса. Снаружи адрес закрыт nginx (демо) и Caddy (продакшен).
- **Здоровье** — `GET /api/health` (процесс жив) и `GET /api/ready` (доступны база и Redis), их используют проверки Docker.
- **Страница «Система»** в админке — очереди, упавшие задачи за час, последние вебхуки, остаток лимита GitHub, расход LLM за сутки, флаги.

## Скриншоты

| Лендинг                               | Отчёт                                                   |
| ------------------------------------- | ------------------------------------------------------- |
| ![Лендинг](docs/images/landing.png)   | ![Отчёт PR #427](docs/images/report.png)                |
| **Входящие**                          | **Новый анализ**                                        |
| ![Входящие](docs/images/inbox.png)    | ![Проход луча по стадиям](docs/images/new-analysis.png) |
| **Дашборд**                           | **Админка: правила и симулятор**                        |
| ![Дашборд](docs/images/dashboard.png) | ![Правила и симулятор](docs/images/admin-rules.png)     |

Swagger UI: ![Swagger](docs/images/swagger.png)

Как снять скриншоты и GIF — [`docs/final/02-setup.md`](docs/final/02-setup.md), шаг 12.

## Документация

| Документ                                                                                   | О чём                                                                  |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [`docs/final/01-concept.md`](docs/final/01-concept.md)                                     | Концепция простыми словами, без технических терминов                   |
| [`docs/final/02-setup.md`](docs/final/02-setup.md)                                         | Что сделать руками: DBeaver, токены, Gemini, GitHub App, CI, скриншоты |
| [`docs/final/03-structure.md`](docs/final/03-structure.md)                                 | Назначение каждой папки и файла                                        |
| [`docs/final/04-testing.md`](docs/final/04-testing.md)                                     | Как проверить каждую функцию F-01…F-40                                 |
| [`docs/final/05-report.md`](docs/final/05-report.md)                                       | Итоговый отчёт: что сделано, что нет, отступления от плана             |
| [`docs/demo-script.md`](docs/demo-script.md)                                               | Сценарий защиты на 7 минут и запасной план                             |
| [`docs/api.md`](docs/api.md)                                                               | Все операции API с примерами                                           |
| [`docs/architecture.md`](docs/architecture.md), [`docs/er-diagram.md`](docs/er-diagram.md) | Архитектура и схема базы                                               |
| [`docs/github-app.md`](docs/github-app.md)                                                 | Создание GitHub App и живые вебхуки                                    |
| [`docs/build-log.md`](docs/build-log.md)                                                   | Журнал 18 фаз сборки с проверками                                      |
| [`docs/CREDITS.md`](docs/CREDITS.md)                                                       | Шрифты, иконки, шейдеры и их лицензии                                  |

**Архитектурные решения (ADR):**

1. [Монорепозиторий npm workspaces и общие схемы](docs/adr/0001-monorepo.md)
2. [Prisma 6 с генератором `prisma-client-js`](docs/adr/0002-prisma-6.md)
3. [PRism никогда не закрывает и не блокирует PR](docs/adr/0003-no-auto-close.md)
4. [LLM как второе мнение, а не судья](docs/adr/0004-llm-second-opinion.md)
5. [Очередь BullMQ и отдельный воркер](docs/adr/0005-queue-bullmq.md)
6. [Короткий access JWT и ротация refresh-токена](docs/adr/0006-refresh-rotation.md)
7. [Режим фикстур: всё работает без интернета](docs/adr/0007-fixtures-mode.md)

## Структура репозитория

```text
PRism/
├── apps/
│   ├── api/                 Express 5 API и воркер BullMQ
│   │   ├── src/
│   │   │   ├── analyzer/    движок: 20 правил, контекст, скоринг
│   │   │   ├── config/      env, логгер, Prisma, Redis, флаги
│   │   │   ├── controllers/ разбор запроса и HTTP-ответ
│   │   │   ├── docs/        OpenAPI и Swagger UI
│   │   │   ├── integrations/ GitHub (live, fixtures, App) и LLM-провайдеры
│   │   │   ├── metrics/     Prometheus
│   │   │   ├── middleware/  auth, роли, валидация, лимиты, ошибки
│   │   │   ├── queue/       очереди и задачи
│   │   │   ├── realtime/    SSE и билеты
│   │   │   ├── routes/      карта URL
│   │   │   ├── services/    бизнес-логика
│   │   │   └── utils/
│   │   ├── prisma/          схема, миграции, сид
│   │   ├── fixtures/        6 эталонных PR, ответы LLM, вебхуки
│   │   ├── scripts/         openapi, запись фикстур, smee
│   │   └── tests/           unit и integration
│   └── web/                 React 19 + Vite 7
│       └── src/             api, auth, components, features, pages, hooks, lib, styles
├── packages/shared/         Zod-схемы, правила, категории, формулы
├── infra/                   docker-compose (dev, demo, prod), Caddy, скрипты деплоя
├── scripts/                 setup, demo, e2e
├── docs/                    ТЗ, журналы, ADR, итоговые документы
└── .github/                 CI и деплой
```

Подробно о каждом файле — [`docs/final/03-structure.md`](docs/final/03-structure.md).

## Решение проблем

| Симптом                                                | Причина и решение                                                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run setup`: «Docker с Compose не найден»          | Запустите Docker Desktop и дождитесь, пока он станет активным                                                                         |
| `P1001: Can't reach database server at localhost:5433` | Контейнеры не запущены: `docker compose -f infra/docker-compose.dev.yml up -d`                                                        |
| `EADDRINUSE` на 3000, 5173 или 8080                    | Порт занят прошлым запуском. Windows: `netstat -ano \| findstr :3000`, затем `taskkill /PID <pid> /F`; macOS и Linux: `lsof -i :3000` |
| `/api/ready` отвечает 503                              | Недоступны база или Redis: `docker ps`                                                                                                |
| Анализ висит «В очереди»                               | Не запущен воркер: в выводе `npm run dev` должен быть процесс `worker`                                                                |
| 404 «не найден в фикстурах»                            | В режиме `fixtures` доступны только 6 эталонных PR. Для любых PR — `GITHUB_MODE=live` и `GITHUB_TOKEN`                                |
| После перезагрузки страницы выкидывает из аккаунта     | Safari на `http://localhost` не сохраняет `Secure`-cookie демо; или адрес туннеля не передан через `--public-url`                     |
| 403 `BAD_ORIGIN` на `/api/auth/refresh`                | Адрес сайта не входит в `CORS_ORIGIN`                                                                                                 |
| 429 на входе или регистрации                           | Лимиты: 10 попыток входа за 15 минут на пару «IP + email», 5 регистраций в час с адреса, 30 анализов в час                            |
| Мнение LLM «Не удалось» с Gemini                       | Модель перегружена (503) или имя модели неверное: используйте `gemini-3.5-flash-lite`                                                 |
| На дашборде снова сотни анализов                       | `SEED_DEMO_HISTORY=true` в `apps/api/.env`. Поставьте `false` и выполните `npm run db:reset -w @prism/api`                            |
| API не стартует и называет переменную                  | Ошибка в `apps/api/.env`: исправьте указанную переменную (значение в сообщении не показывается)                                       |

## Лицензия

MIT, © 2026 MrToHa. См. [`LICENSE`](LICENSE).
