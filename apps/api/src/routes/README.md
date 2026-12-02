# apps/api/src/routes и controllers — маршруты и контроллеры

Запрос проходит по цепочке **routes → middleware → controllers → services**:

- `routes/*.routes.js` описывает «метод + путь → middleware → контроллер». Больше ничего.
- `controllers/*.controller.js` берёт `req.valid` и `req.user`, вызывает сервис и отдаёт статус. Бизнес-логики в контроллерах нет.
- `services/*.service.js` содержит логику и работу с базой. Сервис ничего не знает про HTTP и при ошибке бросает `HttpError`.

Благодаря такому делению сервис можно вызвать из воркера, сида или теста без Express, а контроллер остаётся в несколько строк.

## routes/index.js

`createRouter()` собирает все роутеры в один, `app.js` монтирует его на `/api`. Каждый следующий роутер подключается одной строкой `router.use(...)`.

Порядок важен: `/analyses/stream-ticket` и `/analyses/events` объявлены **раньше** `/analyses/:id`, иначе Express принял бы `events` за `:id`.

## system.routes.js + system.controller.js

| Маршрут           | Контроллер | Ответ                                                                       |
| ----------------- | ---------- | --------------------------------------------------------------------------- |
| `GET /api/health` | `health`   | 200 `{ status: "ok", version, uptimeSeconds }`                              |
| `GET /api/ready`  | `ready`    | 200 `{ status: "ready", db, redis }` или 503 `{ status: "not_ready", ... }` |
| `GET /api/config` | `config`   | 200 `{ flags, githubMode, version, demoMode, appSlug }`                     |

**health и ready — разные вопросы.** `health` отвечает «процесс жив?» и не трогает базу: Docker по нему решает, перезапускать ли контейнер. Если бы health проверял базу, падение PostgreSQL заставило бы Docker бесконечно перезапускать исправный API. `ready` отвечает «готов ли обслуживать запросы?»: проверяет базу и Redis, балансировщик по нему решает, слать ли трафик.

`GET /api/system/status` — `requireAuth` → `requireRole("ADMIN")` → `status`: версия, флаги, база, Redis, очереди, упавшие задачи за час, последние вебхуки, лимиты GitHub, расход LLM (фаза 12, подробности — `services/README.md`).

## auth.routes.js + auth.controller.js

| Маршрут                               | Цепочка                                                            | Ответ                                                       |
| ------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------- |
| `POST /api/auth/register`             | `registerLimiter` → `validate(registerBody)` → `register`          | 201 publicUser                                              |
| `POST /api/auth/login`                | `loginLimiter` → `validate(loginBody)` → `login`                   | 200 `{ accessToken, tokenType: "Bearer", expiresIn, user }` |
| `GET /api/auth/me`                    | `requireAuth` → `me`                                               | 200 publicUser                                              |
| `PATCH /api/auth/password`            | `requireAuth` → `validate(changePasswordBody)` → `changePassword`  | 204                                                         |
| `POST /api/auth/refresh`              | флаг → `originCheck` → `refresh`                                   | 200 как у входа + новая cookie                              |
| `POST /api/auth/logout`               | флаг → `originCheck` → `logout`                                    | 204, cookie очищена                                         |
| `POST /api/auth/logout-all`           | флаг → `requireAuth` → `logoutAll`                                 | 204, cookie очищена                                         |
| `GET /api/auth/sessions`              | флаг → `requireAuth` → `listSessions`                              | 200 `SessionItem[]`                                         |
| `DELETE /api/auth/sessions/:familyId` | флаг → `requireAuth` → `validate(familyIdParam)` → `revokeSession` | 204                                                         |

Лимитер стоит **до** валидации, чтобы даже кривые запросы считались попытками. Демо-вход описан ниже, в разделе демо.

Пять маршрутов сессий закрыты `requireFlag("AUTH_REFRESH")`: при `AUTH_REFRESH=false` они отвечают 404 `FEATURE_DISABLED`, вход не ставит cookie, а access живёт 1 час. Контроллер читает cookie `prism_rt` (её разбирает `cookie-parser`), передаёт сервисам браузер и IP (`req.ip` учитывает `TRUST_PROXY`) и ставит или очищает cookie. При ошибке refresh cookie очищается, только если сервис пометил ошибку флагом `clearCookie` (см. `token.service.js`).

## users.routes.js + users.controller.js

| Маршрут                                | Доступ | Ответ                                              |
| -------------------------------------- | ------ | -------------------------------------------------- |
| `GET /api/users?q=&role=&page=&limit=` | admin  | 200 `{ data: [publicUser + analysesCount], meta }` |
| `PATCH /api/users/me`                  | user   | 200 publicUser                                     |
| `PATCH /api/users/:id/role`            | admin  | 200 publicUser                                     |

Порядок middleware для админских маршрутов: `requireAuth` (кто ты? иначе 401) → `requireRole("ADMIN")` (можно ли тебе? иначе 403) → `validate` (корректны ли данные? иначе 400). Поэтому гость всегда получает 401, а обычный пользователь — 403, даже если прислал мусор.

`index.js` подключает `apiLimiter` (600 запросов за 15 минут с IP) ко всем маршрутам `/api`, кроме `/health` и `/ready`: их часто опрашивают Docker и мониторинг.

## Маршруты фазы 7

Все контроллеры фазы устроены одинаково: берут `req.valid` и `req.user`, вызывают сервис и передают `req.id` как `requestId`, чтобы запись аудита ссылалась на запрос в логах.

### analyses.routes.js + analyses.controller.js

Четыре маршрута живого статуса стоят первыми и закрыты `requireFlag("QUEUE_ENABLED")`: без очереди они отвечают 404 `FEATURE_DISABLED`. Флаг проверяется раньше авторизации, чтобы клиент сразу понял, что функции нет.

| Маршрут                                | Цепочка                                                       | Ответ                           |
| -------------------------------------- | ------------------------------------------------------------- | ------------------------------- |
| `POST /api/analyses/stream-ticket`     | флаг → `requireAuth` → `inboxTicket`                          | 201 `{ ticket, expiresIn: 30 }` |
| `GET /api/analyses/events?ticket=`     | флаг → `validate(streamQuery)` → `inboxEvents`                | 200 `text/event-stream`         |
| `POST /api/analyses/:id/stream-ticket` | флаг → `requireAuth` → `validate(idParam)` → `analysisTicket` | 201 `{ ticket, expiresIn: 30 }` |
| `GET /api/analyses/:id/events?ticket=` | флаг → `validate(idParam, streamQuery)` → `analysisEvents`    | 200 `text/event-stream`         |

Потоки не проходят `requireAuth`: `EventSource` не умеет слать заголовок `Authorization`, поэтому доступ даёт одноразовый билет (см. `src/realtime/README.md`). Билета нет или он недействителен — 401. `ticket` в схеме необязательный именно ради этого: иначе запрос без билета получил бы 400 вместо 401.

Остальной роутер закрыт `requireAuth`. Доступ к конкретному анализу проверяет сервис (`assertAnalysisAccess`): чужой — 403, несуществующий — 404.

| Маршрут                               | Цепочка                                                       | Ответ                          |
| ------------------------------------- | ------------------------------------------------------------- | ------------------------------ |
| `GET /api/analyses`                   | `validate(listAnalysesQuery)` → `list`                        | 200 `{ data, meta }`           |
| `POST /api/analyses`                  | `analysesLimiter` → `validate(createAnalysisBody)` → `create` | 201 отчёт: DONE или QUEUED     |
| `GET /api/analyses/:id`               | `validate(idParam)` → `getById`                               | 200 отчёт                      |
| `PATCH /api/analyses/:id`             | `validate(idParam, decisionBody)` → `decide`                  | 200 отчёт с решением           |
| `DELETE /api/analyses/:id`            | `validate(idParam)` → `remove`                                | 204                            |
| `POST /api/analyses/:id/rerun`        | `validate(idParam)` → `rerun`                                 | 202 отчёт или `{ id, status }` |
| `GET /api/analyses/:id/history`       | `validate(idParam)` → `history`                               | 200 точки истории PR           |
| `GET /api/analyses/:id/comment?tone=` | `validate(idParam, commentQuery)` → `comment`                 | 200 `{ tone, markdown }`       |

`analysesLimiter` (30 анализов в час) считает по пользователю, а не по IP, поэтому стоит после `requireAuth`. Rerun всегда отвечает 202: без очереди тело — готовый отчёт, с очередью — `{ id, status: "QUEUED" }`, а результат приходит по SSE.

### repositories.routes.js + repositories.controller.js

| Маршрут                        | Доступ                   | Ответ                                       |
| ------------------------------ | ------------------------ | ------------------------------------------- |
| `GET /api/repositories?q=`     | user (свои), admin (все) | 200 `{ data: [... + analysesCount], meta }` |
| `POST /api/repositories`       | user                     | 201 репозиторий                             |
| `GET /api/repositories/:id`    | владелец или admin       | 200 репозиторий + `recentAnalyses`          |
| `PATCH /api/repositories/:id`  | владелец или admin       | 200 репозиторий                             |
| `DELETE /api/repositories/:id` | admin (`requireRole`)    | 204 или 409 `REPOSITORY_HAS_ANALYSES`       |

### rules.routes.js + rules.controller.js

Каталог правил публичный: открытые критерии — часть идеи PRism, автор PR должен видеть, по чему его оценили. Изменение — только admin.

| Маршрут                    | Цепочка                                                                                  | Ответ              |
| -------------------------- | ---------------------------------------------------------------------------------------- | ------------------ |
| `GET /api/rules`           | `list`                                                                                   | 200 правила        |
| `GET /api/rules/:id`       | `validate(idParam)` → `getById`                                                          | 200 правило        |
| `PATCH /api/rules/:id`     | `requireAuth` → `requireRole("ADMIN")` → `validate` → `update`                           | 200 правило        |
| `POST /api/rules/simulate` | `requireAuth` → `requireRole("ADMIN")` → `validate({ body: simulateBody })` → `simulate` | 200 итог симуляции |

### trust.routes.js + trust.controller.js

Весь роутер: `requireAuth` → `requireRole("ADMIN")`. `GET /api/trust?status=`, `POST /api/trust` (201), `PATCH /api/trust/:id`, `DELETE /api/trust/:id` (204).

### stats.routes.js + stats.controller.js

| Маршрут                                       | Доступ | Ответ                |
| --------------------------------------------- | ------ | -------------------- |
| `GET /api/stats/overview?days=&repositoryId=` | user   | 200 сводка           |
| `GET /api/stats/rules`                        | admin  | 200 точность правил  |
| `GET /api/stats/trends?days=&repositoryId=`   | user   | 200 вердикты по дням |

### demo.routes.js + demo.controller.js

Без авторизации: `GET /api/demo/analyses` — 6 эталонов, `GET /api/demo/analyses/:id` — отчёт эталона или 404.

`POST /api/auth/demo-login` объявлен в `auth.routes.js` за `requireFlag("DEMO_MODE")` и `loginLimiter`. При выключенном флаге маршрут отвечает 404 `FEATURE_DISABLED`, при включённом выдаёт токен демо-аккаунта `maintainer@prism.local`.

## Маршруты фазы 10: GitHub App

Все три маршрута за флагом `GITHUB_APP`: при `false` — 404 `FEATURE_DISABLED`.

### webhooks.routes.js + webhooks.controller.js

| Маршрут                     | Цепочка                                  | Ответ                                                        |
| --------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| `POST /api/webhooks/github` | `requireFlag` → `webhookRaw` → `receive` | 202 `{ analysisId }`, 200, 400, 401 `INVALID_SIGNATURE`, 503 |

Роутер монтируется в `app.js` отдельно, как `app.use("/api", webhooksRoutes)`, и **раньше** `express.json()` (см. `middleware/README.md`). Лимит `apiLimiter` на него не действует: GitHub шлёт доставки с небольшого набора адресов, и при пачке событий общий лимит на IP отрезал бы настоящие вебхуки. Защита здесь — подпись.

`receive` идёт строго по порядку:

1. Тело должно быть `Buffer` (`Content-Type: application/json`), иначе 400.
2. `verifySignature` от сырых байтов. Неверно, нет заголовка или на сервере нет секрета — 401 `INVALID_SIGNATURE` и запись в журнал доставок. Подпись проверяется **до** проверки остальных заголовков и разбора JSON: неподписанный запрос не должен узнать о сервере ничего, кроме 401.
3. Нет `X-GitHub-Delivery` или `X-GitHub-Event` — 400.
4. `JSON.parse`; битый JSON — 400 `INVALID_JSON`.
5. `claimDelivery`: повтор — 200 `{ duplicate: true }`.
6. `handleEvent` и ответ с его статусом. Если обработчик бросил ошибку, `releaseDelivery` снимает отметку, чтобы GitHub мог переотправить доставку, и ошибка уходит в `errorHandler`.

### github.routes.js + github.controller.js

| Маршрут                       | Доступ     | Ответ                                 |
| ----------------------------- | ---------- | ------------------------------------- |
| `GET /api/github/install-url` | user       | 200 `{ url }` со state на 10 минут    |
| `GET /api/github/callback`    | без токена | 302 на `APP_URL/app/repositories?...` |

Callback — переход браузера с GitHub, поэтому `requireAuth` на нём нет: пользователь определяется по подписанному `state`. Параметры `installation_id`, `setup_action`, `state` проверяет `githubCallbackQuery`; нечисловой `installation_id` даёт 400, а все остальные проблемы (неверный state, установка ждёт одобрения) — редирект с кодом в адресе, чтобы человек вернулся в кабинет, а не смотрел на JSON с ошибкой.

## Маршруты фазы 12: аудит, авторы, поиск, метрики

| Маршрут                        | Файлы                                                   | Цепочка                                                                             | Ответ                                              |
| ------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------- |
| `GET /api/audit`               | `audit.routes.js` + `audit.controller.js`               | `requireAuth` → `requireRole("ADMIN")` → `validate({ query: auditQuery })` → `list` | 200 страница журнала                               |
| `GET /api/contributors/:login` | `contributors.routes.js` + `contributors.controller.js` | `requireAuth` → `validate({ params: loginParam })` → `getByLogin`                   | 200 профиль или 404                                |
| `GET /api/search?q=`           | `search.routes.js` + `search.controller.js`             | `requireAuth` → `validate({ query: searchQuery })` → `search`                       | 200 `{ analyses, authors, rules }`                 |
| `GET /metrics`                 | `app.js` → `metrics/prometheus.js`                      | `metricsHandler`                                                                    | 200 text/plain или 404 при `METRICS_ENABLED=false` |

`loginParam` проверяет логин только как строку длиной 1–100: логин, которого нет среди анализов, всё равно даёт 404, поэтому отдельная проверка формата логина GitHub ничего бы не добавила.

`/metrics` смонтирован в `app.js` **вне** `/api`: так его ждёт Prometheus по умолчанию, и на него не действуют лимиты запросов API. Middleware `httpMetrics` подключён в `app.js` сразу после `requestId` и замеряет каждый запрос; метка `route` — шаблон маршрута (`req.baseUrl + req.route.path`), например `/api/contributors/:login`. Если маршрут не найден — `unmatched`, чтобы случайные адреса сканеров не плодили новые ряды метрики.
