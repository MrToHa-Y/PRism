# Справочник REST API PRism

Документ описывает эндпоинты контрольной точки M1 (фаза 7), живого статуса (фаза 8), сессий (фаза 9), GitHub App с вебхуками (фаза 10), а также симулятор весов, тренды, профиль автора, поиск, аудит, состояние системы и метрики Prometheus (фаза 12).

Интерактивная версия с теми же схемами — Swagger UI: `http://localhost:3000/api/docs`, JSON — `http://localhost:3000/api/docs.json`. Примеры ответов ниже сняты с настоящего API в режиме фикстур.

## Общие правила

- Базовый адрес: `http://localhost:3000/api`. Тела запросов и ответов — JSON (`Content-Type: application/json`).
- Защищённые эндпоинты требуют заголовок `Authorization: Bearer <accessToken>`. Токен выдаёт `POST /auth/login`.
- Каждый ответ содержит заголовок `X-Request-Id`; тот же идентификатор есть в теле ошибки и в логах сервера. Свой идентификатор можно передать в запросе заголовком `X-Request-Id`.
- Даты — строки ISO 8601 в UTC. Идентификаторы — целые числа.
- Лишние поля в теле запроса не игнорируются, а дают 400: например, `role` при регистрации или `createdById` при создании анализа.
- Ответы никогда не содержат `passwordHash` и хешей токенов.

### Формат ошибки

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Некорректные данные",
    "details": [{ "path": "prUrl", "message": "Ожидается ссылка вида https://github.com/owner/repo/pull/123" }],
    "requestId": "abb29e55-ec54-461d-a496-b2b70e94dd6b"
  }
}
```

| Статус | Коды                                                                                   | Когда                                         |
| ------ | -------------------------------------------------------------------------------------- | --------------------------------------------- |
| 400    | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_CREDENTIALS` (смена пароля)               | Данные не прошли схему или нарушают правило   |
| 401    | `UNAUTHORIZED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` (вход)                          | Нет токена, токен неверный или истёк          |
| 403    | `FORBIDDEN`                                                                            | Роль не подходит или ресурс чужой             |
| 404    | `NOT_FOUND`, `PR_NOT_FOUND`, `REPOSITORY_NOT_FOUND`, `FEATURE_DISABLED`                | Нет записи, PR или функция выключена флагом   |
| 409    | `EMAIL_TAKEN`, `ANALYSIS_EXISTS`, `ANALYSIS_NOT_READY`, `TRUST_EXISTS`, `REPOSITORY_HAS_ANALYSES`, `CANNOT_CHANGE_OWN_ROLE`, `CONFLICT` | Конфликт с текущим состоянием данных |
| 429    | `RATE_LIMITED`, `GITHUB_RATE_LIMITED`                                                  | Превышен лимит PRism (см. заголовок `Retry-After`) или лимит GitHub (в `details` — время сброса) |
| 502    | `GITHUB_UNAVAILABLE`                                                                   | GitHub недоступен или отклонил токен          |
| 503    | `DB_UNAVAILABLE`, `QUEUE_UNAVAILABLE`                                                  | База или очередь недоступны                   |

### Пагинация

Списки принимают `page` (с 1) и `limit` (1–100, по умолчанию 25) и отвечают так:

```json
{ "data": [], "meta": { "page": 1, "limit": 25, "total": 2, "totalPages": 1 } }
```

### Лимиты запросов

| Что                    | Лимит                        | Ключ          |
| ---------------------- | ---------------------------- | ------------- |
| Все `/api`, кроме health и ready | 600 запросов за 15 минут | IP            |
| `POST /auth/login`, `POST /auth/demo-login` | 10 попыток за 15 минут | IP + email    |
| `POST /auth/register`  | 5 в час                      | IP            |
| `POST /analyses`       | 30 в час                     | пользователь  |

### Сокращения в разделах

- **Доступ:** `guest` — без токена; `user` — любой вошедший; `владелец` — создал анализ (`createdById`) или добавил его репозиторий (`addedById`); `admin` — роль ADMIN.
- В примерах `$TOKEN` — значение `accessToken` из ответа входа.

---

## Система

### GET /health

Процесс жив. Не проверяет базу: по нему Docker решает, перезапускать ли контейнер.

- **Доступ:** guest.
- **Ответ 200:** `{ "status": "ok", "version": "0.1.0", "uptimeSeconds": 42 }`

### GET /ready

Готов ли сервер обслуживать запросы: `SELECT 1` в PostgreSQL и `PING` в Redis, если он обязателен, с таймаутом 2 секунды.

- **Доступ:** guest.
- **Ответ 200:** `{ "status": "ready", "db": "ok", "redis": "ok" }`
- **503:** `{ "status": "not_ready", "db": "down", "redis": "ok" }`

### GET /config

Публичная конфигурация для фронтенда: фича-флаги, режим GitHub, версия, демо-режим.

- **Доступ:** guest.
- **Ответ 200:**

```json
{
  "flags": { "AUTH_REFRESH": true, "GITHUB_APP": false, "QUEUE_ENABLED": false, "LLM_ENABLED": true, "CHECK_RUNS": false, "METRICS_ENABLED": true, "DEMO_MODE": false },
  "githubMode": "fixtures",
  "version": "0.1.0",
  "demoMode": false,
  "appSlug": null
}
```

### GET /docs, GET /docs.json

Swagger UI и спецификация OpenAPI 3.1. **Доступ:** guest.

---

## Авторизация

### POST /auth/register

Регистрация. Роль всегда USER, токен не выдаётся — после регистрации нужен вход.

- **Доступ:** guest. **Лимит:** 5 в час с IP.
- **Тело:**

| Поле       | Тип    | Правила                                                     |
| ---------- | ------ | ----------------------------------------------------------- |
| `email`    | string | email, приводится к нижнему регистру                        |
| `name`     | string | 2–60 символов                                               |
| `password` | string | 8–72 символа, хотя бы одна буква и одна цифра               |

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"anna@example.com","name":"Анна","password":"Secret12345"}'
```

- **Ответ 201:** `{ "id": 3, "email": "anna@example.com", "name": "Анна", "role": "USER", "githubLogin": null, "lastLoginAt": null, "createdAt": "2026-12-02T18:00:00.000Z" }`
- **Ошибки:** 400 `VALIDATION_ERROR` (в том числе поле `role` в теле), 409 `EMAIL_TAKEN`, 429.

### POST /auth/login

Вход по email и паролю. Неверный пароль и несуществующий email дают одинаковый ответ за одинаковое время. При `AUTH_REFRESH=true` (по умолчанию) ответ дополнительно ставит cookie `prism_rt` с refresh-токеном новой сессии на 30 дней; при `AUTH_REFRESH=false` cookie нет, а `expiresIn` равен 3600.

- **Доступ:** guest. **Лимит:** 10 попыток за 15 минут на пару IP + email.
- **Тело:** `{ "email": "maintainer@prism.local", "password": "Demo12345!" }`

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"maintainer@prism.local","password":"Demo12345!"}'
```

- **Ответ 200:**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": { "id": 1, "email": "maintainer@prism.local", "name": "Demo Maintainer", "role": "USER", "githubLogin": null, "lastLoginAt": "2026-12-02T18:07:58.601Z", "createdAt": "2026-12-02T18:07:58.540Z" }
}
```

- **Ошибки:** 400, 401 `INVALID_CREDENTIALS` («Неверный email или пароль»), 429.

### POST /auth/demo-login

Вход демо-мейнтейнером `maintainer@prism.local` одной кнопкой.

- **Доступ:** guest. **Флаг:** `DEMO_MODE`.
- **Ответ 200:** как у `POST /auth/login`.
- **Ошибки:** 404 `FEATURE_DISABLED` при `DEMO_MODE=false`:

```json
{ "error": { "code": "FEATURE_DISABLED", "message": "Эта функция выключена в настройках сервера", "requestId": "2002e785-..." } }
```

### GET /auth/me

Текущий пользователь по токену.

- **Доступ:** user. **Заголовок:** `Authorization: Bearer $TOKEN`.
- **Ответ 200:** публичный пользователь (как `user` в ответе входа).
- **Ошибки:** 401 `UNAUTHORIZED`, 401 `TOKEN_EXPIRED`.

### POST /auth/refresh

Обменять refresh-cookie на новый access и новую cookie той же сессии. Старая cookie после этого недействительна.

- **Доступ:** cookie `prism_rt` (без `Authorization`). **Флаг:** `AUTH_REFRESH`. **Заголовок:** `Origin` сайта из `CORS_ORIGIN` (или `Referer`).

```bash
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Origin: http://localhost:5173" -b cookies.txt -c cookies.txt
```

- **Ответ 200:** как у `POST /auth/login`, плюс `Set-Cookie: prism_rt=…; Path=/api/auth; HttpOnly; SameSite=Strict`.
- **Ошибки:**
  - 401 `TOKEN_INVALID` — cookie нет, она неизвестна или истекла; cookie очищается. Тот же код без очистки — вторая вкладка в окне 10 секунд.
  - 401 `TOKEN_REUSE` — повтор уже использованной cookie: вся сессия отозвана, аудит `auth.token_reuse`.
  - 403 `BAD_ORIGIN`, 404 `FEATURE_DISABLED`.

### POST /auth/logout

Завершить сессию этого устройства и очистить cookie. Без cookie тоже 204.

- **Доступ:** cookie. **Флаг:** `AUTH_REFRESH`. **Заголовок:** `Origin`. **Ответ 204.** **Ошибки:** 403 `BAD_ORIGIN`, 404.

### POST /auth/logout-all

Завершить все сессии пользователя, очистить cookie, аудит `auth.logout_all`. Уже выданные access доживают свои 15 минут.

- **Доступ:** user. **Флаг:** `AUTH_REFRESH`. **Ответ 204.** **Ошибки:** 401, 404.

### GET /auth/sessions

Активные устройства пользователя. Если запрос несёт cookie, текущая сессия помечена `current: true`.

- **Доступ:** user. **Флаг:** `AUTH_REFRESH`.
- **Ответ 200:**

```json
[
  { "familyId": "dee48164-b1c2-406d-9833-d6036e93ed7a", "userAgent": "Mozilla/5.0 (Windows NT 10.0) Firefox/133.0", "ip": "192.168.1.x", "createdAt": "2026-12-02T20:37:13.069Z", "lastUsedAt": "2026-12-02T20:52:14.092Z", "current": true },
  { "familyId": "c4194237-162f-49c1-af52-88bb3a0e9a3d", "userAgent": "Phone", "ip": "10.0.0.x", "createdAt": "2026-12-01T08:10:03.799Z", "lastUsedAt": "2026-12-02T19:01:44.310Z", "current": false }
]
```

- **Ошибки:** 401, 404.

### DELETE /auth/sessions/:familyId

Завершить одну сессию из списка. Если это текущая сессия, cookie очищается.

- **Доступ:** user, только свои. **Флаг:** `AUTH_REFRESH`. **Ответ 204.** **Ошибки:** 401, 403 `FORBIDDEN` (чужая), 404 `NOT_FOUND`.

### PATCH /auth/password

Смена пароля.

- **Доступ:** user.
- **Тело:** `{ "currentPassword": "Demo12345!", "newPassword": "NewSecret123" }` — новый пароль по правилам регистрации и не равен текущему.
- **Ответ 204** без тела. Все сессии, кроме текущей (по cookie), завершаются; аудит `auth.password_change`.
- **Ошибки:** 400 `VALIDATION_ERROR`, 400 `INVALID_CREDENTIALS` (неверный текущий), 401.

---

## Пользователи

### GET /users

Список пользователей с числом анализов.

- **Доступ:** admin.
- **Query:** `q` (поиск по email и имени), `role` (`USER` | `ADMIN`), `page`, `limit`.
- **Ответ 200:** `{ "data": [{ "id": 1, "email": "...", "name": "...", "role": "USER", "githubLogin": null, "lastLoginAt": "...", "createdAt": "...", "analysesCount": 2 }], "meta": { ... } }`
- **Ошибки:** 400, 401, 403.

### PATCH /users/me

Изменить своё имя.

- **Доступ:** user. **Тело:** `{ "name": "Анна Петрова" }`.
- **Ответ 200:** публичный пользователь. **Ошибки:** 400, 401.

### PATCH /users/:id/role

Сменить роль. Новая роль действует со следующего access-токена.

- **Доступ:** admin. **Тело:** `{ "role": "ADMIN" }`.
- **Ответ 200:** публичный пользователь.
- **Ошибки:** 400, 401, 403, 404, 409 `CANNOT_CHANGE_OWN_ROLE`.

---

## Анализы

Анализ — проверка одного коммита (`headSha`) одного PR. Новый коммит в том же PR — новый анализ; все анализы PR связывает `prKey` (`owner/repo#номер`).

Статусы: `QUEUED` → `RUNNING` → `DONE` | `FAILED`. Стадии: `QUEUED`, `FETCHING`, `ANALYZING`, `SAVING`, `LLM`, `DONE`, `FAILED`. Вердикты: `CLEAN`, `REVIEW`, `SLOP`. Решения: `PENDING`, `CONFIRMED_SLOP`, `FALSE_POSITIVE`, `ACCEPTED`. Статус LLM: `PENDING` (мнение ещё не получено), `DONE`, `FAILED` (сбой, таймаут или ответ не по схеме — скор остаётся скором правил), `LIMITED` (исчерпан дневной бюджет `LLM_DAILY_LIMIT` или квота провайдера, ответ 429), `DISABLED` (`LLM_ENABLED=false` или нет ключа). Без очереди ответ на создание уже содержит итоговый статус LLM; с очередью анализ становится `DONE` с `llmStatus: "PENDING"`, а итог приходит событием SSE `llm`.

### GET /analyses

Список анализов. USER видит анализы, которые запустил сам, и анализы своих репозиториев; ADMIN — все.

- **Доступ:** user.
- **Query:**

| Параметр               | Тип                                          | Пример                      |
| ---------------------- | -------------------------------------------- | --------------------------- |
| `verdict`              | вердикты через запятую, без учёта регистра   | `SLOP,REVIEW`               |
| `repositoryId`         | число                                        | `1`                         |
| `author`               | логин GitHub, без учёта регистра             | `code-helper-2026`          |
| `minScore`, `maxScore` | 0–100, `minScore ≤ maxScore`                 | `60`                        |
| `decision`             | решение                                      | `PENDING`                   |
| `status`               | статус                                       | `DONE`                      |
| `trigger`              | `MANUAL`, `WEBHOOK`, `SEED`                  | `MANUAL`                    |
| `q`                    | подстрока заголовка или `prKey`              | `tinyparse`                 |
| `from`, `to`           | дата ISO                                     | `2026-11-01`                |
| `sort`, `order`        | `createdAt` \| `score`, `asc` \| `desc`      | `score`, `desc`             |
| `page`, `limit`        | пагинация                                    | `1`, `25`                   |

```bash
curl "http://localhost:3000/api/analyses?verdict=SLOP&sort=score&order=desc&limit=2" \
  -H "Authorization: Bearer $TOKEN"
```

- **Ответ 200** (строка списка без сигналов):

```json
{
  "data": [
    {
      "id": 1,
      "prKey": "openfield/tinyparse#427",
      "prUrl": "https://github.com/openfield/tinyparse/pull/427",
      "title": "Fix critical memory leak in parser module",
      "authorLogin": "code-helper-2026",
      "authorAvatar": "https://avatars.githubusercontent.com/code-helper-2026",
      "headSha": "2d482763af30ef4fcdfd27052a48260d4819d7e5",
      "status": "DONE",
      "stage": "DONE",
      "trigger": "MANUAL",
      "score": 78,
      "verdict": "SLOP",
      "categoryPoints": { "author": 30, "description": 23, "commits": 5, "diff": 10, "branch": 5, "traces": 0, "llm": 5 },
      "aiTraces": [],
      "decision": "PENDING",
      "llmStatus": "DONE",
      "createdAt": "2026-12-02T18:07:58.658Z",
      "repository": { "id": 1, "fullName": "openfield/tinyparse" }
    }
  ],
  "meta": { "page": 1, "limit": 2, "total": 1, "totalPages": 1 }
}
```

- **Ошибки:** 400 (например, `minScore` больше `maxScore` или неизвестный вердикт), 401.

### POST /analyses

Проанализировать PR по ссылке. Хвост ссылки (`/files`, `#issuecomment-…`) отбрасывается. Если репозитория нет в PRism, он создаётся с владельцем — автором запроса.

- **Без очереди** (`QUEUE_ENABLED=false` или пустой `REDIS_URL`) анализ выполняется синхронно: ответ уже содержит готовый отчёт со статусом `DONE`.
- **С очередью** ответ приходит сразу (меньше 200 мс) с той же формой отчёта, но `status` и `stage` равны `QUEUED`, `score` и `verdict` — `null`, `signals` и `notTriggered` пустые. Дальше статус приходит по SSE (см. «Живой статус») или через `GET /analyses/:id`.
- Очередь включена, но Redis недоступен — 503 `QUEUE_UNAVAILABLE`, запись не создаётся.

- **Доступ:** user. **Лимит:** 30 в час на пользователя.
- **Тело:** `{ "prUrl": "https://github.com/openfield/tinyparse/pull/427" }`

```bash
curl -X POST http://localhost:3000/api/analyses \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"prUrl":"https://github.com/openfield/tinyparse/pull/427"}'
```

- **Ответ 201** — полный отчёт (сокращено: из 10 сигналов показаны 2, из 10 несработавших правил — 1):

```json
{
  "id": 1,
  "repositoryId": 1,
  "createdById": 1,
  "prNumber": 427,
  "prUrl": "https://github.com/openfield/tinyparse/pull/427",
  "prKey": "openfield/tinyparse#427",
  "title": "Fix critical memory leak in parser module",
  "authorLogin": "code-helper-2026",
  "headSha": "2d482763af30ef4fcdfd27052a48260d4819d7e5",
  "headRef": "main",
  "baseRef": "main",
  "additions": 48,
  "deletions": 6,
  "changedFiles": 3,
  "status": "DONE",
  "stage": "DONE",
  "trigger": "MANUAL",
  "score": 78,
  "verdict": "SLOP",
  "categoryPoints": { "author": 30, "description": 23, "commits": 5, "diff": 10, "branch": 5, "traces": 0, "llm": 5 },
  "aiTraces": [],
  "metrics": { "filesChanged": 3, "additions": 48, "deletions": 6, "codeFiles": 2, "testFiles": 1, "docFiles": 0, "sensitiveFiles": [], "addedCodeLines": 25, "addedCommentLines": 13, "commentRatio": 0.52, "onlyDocs": false },
  "trustStatus": null,
  "trustReason": null,
  "llmStatus": "DONE",
  "llmOpinion": {
    "claimsMatchDiff": false,
    "confidence": 0.33,
    "reasons": ["Описание обещает исправление утечки памяти, но дифф меняет только комментарии и одну проверку на null"],
    "model": "cached-opinions",
    "provider": "cached",
    "cached": true
  },
  "decision": "PENDING",
  "notes": null,
  "engineVersion": "1.0.0",
  "rulesHash": "e0837d775280ba32a2d6aef74ea885a03a01cb22cade1c725b6dbf181329a2f8",
  "durationMs": 84,
  "isReference": false,
  "repository": { "id": 1, "fullName": "openfield/tinyparse", "reviewThreshold": 30, "slopThreshold": 60, "installationId": null, "checkRunEnabled": false },
  "createdBy": { "id": 1, "email": "maintainer@prism.local", "name": "Demo Maintainer", "role": "USER" },
  "decidedBy": null,
  "signals": [
    {
      "id": 2,
      "ruleId": 2,
      "status": "TRIGGERED",
      "strength": 0.85,
      "points": 17,
      "evidence": "17 PR в 14 репозиториев за сутки (порог 10)",
      "rule": {
        "id": 2,
        "code": "AUTHOR_PR_BURST",
        "name": "Всплеск PR",
        "category": "author",
        "weight": 20,
        "description": "За последние сутки автор открыл слишком много PR по всему GitHub. Так выглядит автоматическая рассылка",
        "howToAvoid": "Открывайте PR по одному и доводите каждый до мержа, прежде чем браться за следующий"
      }
    },
    {
      "id": 5,
      "ruleId": 7,
      "status": "TRIGGERED",
      "strength": 1,
      "points": 10,
      "evidence": "Найдено 15 характерных фраз: “This PR introduces”, “comprehensive”, “thorough review”, “This change aims to” и ещё 11",
      "rule": { "id": 7, "code": "DESC_LLM_PHRASES", "name": "Шаблонные фразы LLM", "category": "description", "weight": 10, "description": "...", "howToAvoid": "Пишите своими словами и конкретно: что сломано, что изменено, как проверено" }
    }
  ],
  "notTriggered": [
    { "id": 3, "code": "AUTHOR_LOW_MERGE_RATIO", "name": "Низкая доля принятых PR", "category": "author", "weight": 15, "description": "...", "howToAvoid": "..." }
  ],
  "startedAt": "2026-12-02T18:07:58.669Z",
  "finishedAt": "2026-12-02T18:07:58.753Z",
  "createdAt": "2026-12-02T18:07:58.658Z",
  "updatedAt": "2026-12-02T18:07:58.754Z"
}
```

Если GitHub-часть упала, ответ всё равно 201, но со `status: "FAILED"`, `errorCode` и `errorMessage`.

- **Ошибки:**

| Статус | Код                    | Пример                                                                                         |
| ------ | ---------------------- | ---------------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`     | `details: [{ "path": "prUrl", "message": "Ожидается ссылка вида https://github.com/owner/repo/pull/123" }]` |
| 401    | `UNAUTHORIZED`         | «Требуется авторизация»                                                                         |
| 404    | `PR_NOT_FOUND`         | «Пул-реквест openfield/tinyparse#999 не найден в фикстурах. Доступны: openfield/tinyparse#412, …» |
| 409    | `ANALYSIS_EXISTS`      | `details: [{ "path": "prUrl", "message": "Анализ уже существует", "analysisId": 1 }]`          |
| 429    | `RATE_LIMITED`         | больше 30 анализов в час                                                                        |
| 429, 502 | `GITHUB_RATE_LIMITED`, `GITHUB_UNAVAILABLE` | только в live-режиме: лимит GitHub исчерпан или GitHub недоступен |

### GET /analyses/:id

Полный отчёт: как в ответе `POST /analyses`.

- **Доступ:** владелец или admin.
- **Ошибки:** 400 (id не число), 401, 403 `FORBIDDEN` (чужой анализ), 404 `NOT_FOUND`.

### PATCH /analyses/:id

Решение мейнтейнера и заметка. Записываются автор решения и время, в аудит — значения до и после.

- **Доступ:** владелец или admin.
- **Тело:** `{ "decision": "CONFIRMED_SLOP", "notes": "Фикс не исправляет утечку" }` — `notes` необязательно (до 2000 символов, `null` очищает).
- **Ответ 200:** полный отчёт с `decision`, `notes`, `decidedAt` и `decidedBy`.
- **Ошибки:** 400, 401, 403, 404, 409 `ANALYSIS_NOT_READY` (анализ ещё не завершён).

### DELETE /analyses/:id

Удалить анализ; сигналы удаляются каскадом, в аудит пишется `analysis.delete`.

- **Доступ:** владелец или admin. **Ответ 204.** **Ошибки:** 400, 401, 403, 404.

### POST /analyses/:id/rerun

Пересчитать тот же коммит на текущих весах и параметрах правил (например, после настройки правила). Триггер анализа не меняется, в аудит пишется `analysis.rerun`.

- **Доступ:** владелец или admin.
- **Ответ 202 без очереди:** пересчитанный полный отчёт.
- **Ответ 202 с очередью:** `{ "id": 42, "status": "QUEUED" }`, итог приходит по SSE.
- **Ошибки:** 400, 401, 403, 404, 409 `CONFLICT` (анализ уже в очереди или выполняется), 503 `QUEUE_UNAVAILABLE`.

### GET /analyses/:id/history

Все анализы того же PR по коммитам, по возрастанию даты.

- **Доступ:** владелец или admin.
- **Ответ 200:**

```json
[
  { "id": 1, "headSha": "2d482763af30ef4fcdfd27052a48260d4819d7e5", "score": 78, "verdict": "SLOP", "categoryPoints": { "author": 30, "description": 23, "commits": 5, "diff": 10, "branch": 5, "traces": 0, "llm": 5 }, "status": "DONE", "createdAt": "2026-12-02T18:07:58.658Z" }
]
```

- **Ошибки:** 400, 401, 403, 404.

### GET /analyses/:id/comment

Черновик вежливого комментария для автора PR в Markdown: советы из сработавших правил без правил об авторе и без следов ИИ, без слова «слоп».

- **Доступ:** владелец или admin.
- **Query:** `tone` — `short` (2 совета), `neutral` (4, по умолчанию), `detailed` (все, с доказательствами).
- **Ответ 200:**

```json
{
  "tone": "short",
  "markdown": "Спасибо за вклад в openfield/tinyparse!\n\nАвтоматическая проверка PRism попросила мейнтейнеров посмотреть этот PR внимательнее. Вот что можно улучшить:\n\n- Пишите своими словами и конкретно: что сломано, что изменено, как проверено.\n- Оставляйте комментарии только там, где код не объясняет сам себя.\n\nКритерии проверки открыты: http://localhost:5173/rules. Это не автоматическое решение — PR посмотрит человек."
}
```

- **Ошибки:** 400 (неизвестный тон), 401, 403, 404, 409 `ANALYSIS_NOT_READY`.

---

## Живой статус

Четыре эндпоинта работают только с очередью; без неё отвечают 404 `FEATURE_DISABLED`. Браузерный `EventSource` не умеет передавать заголовок `Authorization`, поэтому JWT сначала меняется на одноразовый билет на 30 секунд, а билет кладётся в адрес потока. Повторно билет не принимается, билет одного анализа не подходит к другому и к потоку входящих.

### POST /analyses/:id/stream-ticket

- **Доступ:** владелец, владелец репозитория или admin (права проверяются здесь).
- **Ответ 201:** `{ "ticket": "bJ3x0Gm2c1y7Qe5uWn8sVq4kRt6pLh9a", "expiresIn": 30 }`
- **Ошибки:** 401, 403, 404.

### GET /analyses/:id/events?ticket=

- **Доступ:** по билету. **Ответ 200**, `Content-Type: text/event-stream`. **Ошибки:** 401 (нет билета, истёк, использован, чужой), 404.

```bash
TICKET=$(curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/analyses/11/stream-ticket | jq -r .ticket)
curl -N "http://localhost:3000/api/analyses/11/events?ticket=$TICKET"
```

```
retry: 3000

event: snapshot
data: {"id":11,"status":"QUEUED","stage":"QUEUED","score":null,"verdict":null,"llmStatus":"DISABLED"}

event: status
data: {"id":11,"status":"RUNNING","stage":"FETCHING"}

event: status
data: {"id":11,"status":"RUNNING","stage":"ANALYZING"}

event: status
data: {"id":11,"status":"RUNNING","stage":"SAVING"}

event: status
data: {"id":11,"status":"DONE","stage":"DONE"}

event: done
data: {"id":11,"score":14,"verdict":"CLEAN","categoryPoints":{"llm":0,"diff":10,"author":0,"branch":0,"traces":0,"commits":0,"description":4}}

event: llm
data: {"id":11,"llmStatus":"DISABLED","score":14,"verdict":"CLEAN","categoryPoints":{"llm":0,"diff":10,"author":0,"branch":0,"traces":0,"commits":0,"description":4}}
```

После `llm` (или `failed { id, errorCode, errorMessage }`) сервер закрывает поток. Если анализ уже завершён, поток сразу отдаёт `snapshot`, `done`, `llm` и закрывается. Каждые 15 секунд приходит комментарий `: ping`.

### POST /analyses/stream-ticket

- **Доступ:** user. **Ответ 201:** `{ ticket, expiresIn: 30 }`. **Ошибки:** 401.

### GET /analyses/events?ticket=

Поток для списка анализов: `analysis.created { id, prKey, title, repository { id, fullName } }` при постановке в очередь и `analysis.updated { id, status, score, verdict }` при смене стадии и завершении. Получатели — создатель анализа, владелец репозитория и все админы. Сервер поток не закрывает.

- **Доступ:** по билету. **Ответ 200** `text/event-stream`. **Ошибки:** 401.

## Репозитории

### GET /repositories

- **Доступ:** user (свои), admin (все).
- **Query:** `q` (подстрока `owner/name`), `page`, `limit`.
- **Ответ 200:** `{ "data": [Repository + analysesCount], "meta": { ... } }`.
- **Ошибки:** 400, 401.

### POST /repositories

Добавить репозиторий вручную. PRism проверяет его через GitHub и сохраняет id и ветку по умолчанию.

- **Доступ:** user.
- **Тело:** `{ "fullName": "openfield/kvcache" }`
- **Ответ 201:**

```json
{
  "id": 2,
  "fullName": "openfield/kvcache",
  "owner": "openfield",
  "name": "kvcache",
  "githubRepoId": 812345602,
  "installationId": null,
  "defaultBranch": "main",
  "reviewThreshold": 30,
  "slopThreshold": 60,
  "autoAnalyze": true,
  "checkRunEnabled": false,
  "isDemo": false,
  "addedById": 1,
  "createdAt": "2026-12-02T18:07:59.025Z",
  "updatedAt": "2026-12-02T18:07:59.025Z",
  "analysesCount": 0
}
```

- **Ошибки:** 400 (не `owner/name`), 401, 404 `REPOSITORY_NOT_FOUND`, 409 `CONFLICT` (уже добавлен, без учёта регистра).

### GET /repositories/:id

Репозиторий и 10 последних анализов (`recentAnalyses`, строки как в списке анализов).

- **Доступ:** владелец или admin. **Ошибки:** 400, 401, 403, 404.

### PATCH /repositories/:id

Пороги вердиктов и настройки. Хотя бы одно поле обязательно.

- **Доступ:** владелец или admin.
- **Тело:** любые из `reviewThreshold` (1–98), `slopThreshold` (2–99), `autoAnalyze`, `checkRunEnabled`. Условие `reviewThreshold < slopThreshold` проверяется вместе с уже сохранёнными значениями.
- **Ответ 200:** репозиторий с `analysesCount`.
- **Ошибки:** 400, 401, 403, 404. Пример 400 для `{ "slopThreshold": 20 }` при сохранённом REVIEW 30:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Порог REVIEW должен быть меньше порога SLOP", "details": [{ "path": "reviewThreshold", "message": "Сейчас REVIEW 30, SLOP 20" }], "requestId": "..." } }
```

### DELETE /repositories/:id

- **Доступ:** admin. **Ответ 204.**
- **Ошибки:** 400, 401, 403, 404, 409 `REPOSITORY_HAS_ANALYSES`:

```json
{ "error": { "code": "REPOSITORY_HAS_ANALYSES", "message": "У репозитория 2 анализа: сначала удалите их", "details": [{ "path": "id", "message": "Есть связанные анализы", "analyses": 2 }], "requestId": "..." } }
```

---

## Правила

### GET /rules

Открытый каталог: 20 правил в порядке категорий (автор, описание, коммиты, дифф, ветка, следы, LLM).

- **Доступ:** guest.
- **Ответ 200** (одно правило):

```json
{
  "id": 2,
  "code": "AUTHOR_PR_BURST",
  "name": "Всплеск PR",
  "category": "author",
  "description": "За последние сутки автор открыл слишком много PR по всему GitHub. Так выглядит автоматическая рассылка",
  "howToAvoid": "Открывайте PR по одному и доводите каждый до мержа, прежде чем браться за следующий",
  "exampleEvidence": "17 PR в 14 репозиториев за сутки (порог 10)",
  "weight": 20,
  "enabled": true,
  "params": { "maxPrsPerDay": 10 },
  "updatedAt": "2026-12-02T18:07:58.498Z"
}
```

### GET /rules/:id

Одно правило. **Доступ:** guest. **Ошибки:** 400, 404.

### PATCH /rules/:id

Настроить правило. Новые значения действуют на следующие анализы и перезапуски.

- **Доступ:** admin.
- **Тело:** любые из `weight` (0–30), `enabled`, `params`. Параметры проверяются схемой конкретного правила: неизвестный ключ или недопустимое значение дают 400.

```bash
curl -X PATCH http://localhost:3000/api/rules/2 \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"weight":18,"params":{"maxPrsPerDay":12}}'
```

- **Ответ 200:** правило с новыми значениями. В аудит пишется `rule.update` с изменёнными полями до и после.
- **Ошибки:** 400, 401, 403 (`user`), 404. Пример 400:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Некорректные параметры правила", "details": [{ "path": "params.minAccountAgeDays", "message": "Слишком маленькое значение: ожидалось, что number будет >=1" }], "requestId": "..." } }
```

### POST /rules/simulate

Симулятор весов: что стало бы с недавними анализами при других весах или выключенных правилах. Ничего не сохраняет. Сеть и GitHub не нужны: скор пересчитывается по сохранённым сигналам той же формулой, что и в движке (сумма баллов по категориям, потолок 100, списки доверия, пороги репозитория).

- **Доступ:** admin.
- **Тело** (все поля необязательны):
  - `weights` — новые веса по коду правила (0–30), например `{ "DESC_LLM_PHRASES": 25 }`;
  - `enabled` — включение и выключение по коду, например `{ "DIFF_NO_TESTS": false }`;
  - `days` — глубина выборки (7–365, по умолчанию 30);
  - `limit` — сколько последних завершённых анализов взять (50–2000, по умолчанию 500).
- «До» — пересчёт с текущими весами из базы, а не скор, сохранённый в анализе. Так разница показывает только эффект предложенной правки, даже если веса уже меняли после анализа.

```bash
curl -X POST http://localhost:3000/api/rules/simulate \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"weights":{"DESC_LLM_PHRASES":25}}'
```

- **Ответ 200** (снят на сиде с демо-историей; 145 анализов за 161 мс, список `changes` сокращён до двух из 48):

```json
{
  "sampleSize": 145,
  "before": { "CLEAN": 105, "REVIEW": 10, "SLOP": 30 },
  "after": { "CLEAN": 100, "REVIEW": 13, "SLOP": 32 },
  "changed": 48,
  "falsePositivesResolved": 0,
  "truePositivesLost": 0,
  "changes": [
    {
      "id": 774,
      "prKey": "openfield/tinyparse#227",
      "title": "Improve error handling across modules",
      "decision": "PENDING",
      "before": { "score": 28, "verdict": "CLEAN" },
      "after": { "score": 43, "verdict": "REVIEW" }
    },
    {
      "id": 818,
      "prKey": "openfield/tinyparse#249",
      "title": "Optimize performance across the codebase",
      "decision": "CONFIRMED_SLOP",
      "before": { "score": 51, "verdict": "REVIEW" },
      "after": { "score": 65, "verdict": "SLOP" }
    }
  ]
}
```

`changed` — анализы, у которых изменился скор или вердикт. `falsePositivesResolved` — анализы с решением `FALSE_POSITIVE`, которые после правки получили вердикт мягче прежнего REVIEW или SLOP. `truePositivesLost` — анализы с решением `CONFIRMED_SLOP`, которые перестали быть SLOP. `changes` — до 50 строк: сначала те, где сменился вердикт, затем по модулю изменения скора.

- **Ошибки:** 400 (неизвестный код правила, вес вне 0–30, лишнее поле), 401, 403.

---

## Доверие

Списки доверия действуют на следующие анализы автора: `VOUCHED` убирает авторские правила, `DENOUNCED` даёт скор 100 и вердикт SLOP с причиной.

### GET /trust

- **Доступ:** admin. **Query:** `status` (`VOUCHED` | `DENOUNCED`), `page`, `limit`.
- **Ответ 200:** `{ "data": [TrustEntry], "meta": { ... } }`. **Ошибки:** 400, 401, 403.

### POST /trust

- **Доступ:** admin.
- **Тело:** `{ "login": "Code-Helper-2026", "status": "DENOUNCED", "reason": "Массовые PR с фантомными фиксами" }` — логин приводится к нижнему регистру, причина 3–300 символов.
- **Ответ 201:**

```json
{
  "id": 1,
  "login": "code-helper-2026",
  "status": "DENOUNCED",
  "reason": "Массовые PR с фантомными фиксами",
  "createdById": 2,
  "createdAt": "2026-12-02T18:07:59.088Z",
  "updatedAt": "2026-12-02T18:07:59.088Z",
  "createdBy": { "id": 2, "email": "admin@prism.local", "name": "Admin", "role": "ADMIN" }
}
```

- **Ошибки:** 400, 401, 403, 409 `TRUST_EXISTS` (`details[0].trustId` — существующая запись).

### PATCH /trust/:id

- **Доступ:** admin. **Тело:** `status` и/или `reason`. **Ответ 200:** запись. **Ошибки:** 400, 401, 403, 404.

### DELETE /trust/:id

- **Доступ:** admin. **Ответ 204.** **Ошибки:** 400, 401, 403, 404.

---

## Статистика

### GET /stats/overview

Сводка по завершённым анализам за период в области видимости пользователя.

- **Доступ:** user.
- **Query:** `days` (7–365, по умолчанию 30), `repositoryId`.
- **Ответ 200** (гистограмма сокращена до 3 из 20 корзин):

```json
{
  "period": { "days": 30, "from": "2026-11-02T00:00:00.000Z", "to": "2026-12-02T23:59:59.999Z" },
  "total": 2,
  "verdicts": { "CLEAN": 1, "REVIEW": 0, "SLOP": 1 },
  "slopShare": 0.5,
  "decisions": { "PENDING": 1, "CONFIRMED_SLOP": 1, "FALSE_POSITIVE": 0, "ACCEPTED": 0 },
  "pendingReview": 0,
  "falsePositiveRate": 0,
  "medianDurationMs": 37.5,
  "inProgress": 0,
  "avgCategoryPoints": { "author": 15, "description": 14, "commits": 2.5, "diff": 6.5, "branch": 2.5, "traces": 0, "llm": 2.5 },
  "topSignals": [
    { "ruleId": 9, "code": "DESC_NO_ISSUE", "category": "description", "count": 2 },
    { "ruleId": 2, "code": "AUTHOR_PR_BURST", "category": "author", "count": 1 }
  ],
  "scoreHistogram": [
    { "from": 70, "to": 74, "count": 0 },
    { "from": 75, "to": 79, "count": 1 },
    { "from": 80, "to": 84, "count": 0 }
  ],
  "previous": { "total": 0, "slopShare": 0, "falsePositiveRate": null }
}
```

`pendingReview` — анализы без решения с вердиктом REVIEW или SLOP. `falsePositiveRate` — доля `FALSE_POSITIVE` среди решений `CONFIRMED_SLOP` и `FALSE_POSITIVE` (`null`, если решений нет).

- **Ошибки:** 400, 401.

### GET /stats/rules

Точность каждого правила по решениям мейнтейнеров.

- **Доступ:** admin.
- **Ответ 200** (одна строка из 20):

```json
{ "ruleId": 2, "code": "AUTHOR_PR_BURST", "name": "Всплеск PR", "category": "author", "weight": 20, "tp": 9, "fp": 3, "n": 12, "precision": 0.75, "lowPrecision": false, "enoughData": true }
```

`tp` — правило сработало, решение `CONFIRMED_SLOP`; `fp` — сработало, решение `FALSE_POSITIVE`; `enoughData` — `n ≥ 10`; `lowPrecision` — точность ниже 0,5 при достаточных данных.

- **Ошибки:** 401, 403.

### GET /stats/trends

Вердикты по дням для графика трендов. Дни без анализов присутствуют с нулями, поэтому линия графика не рвётся.

- **Доступ:** user. Пользователь видит анализы, которые запускал сам, и анализы своих репозиториев; админ — все.
- **Query:** `days` (7–365, по умолчанию 30), `repositoryId`.
- **Ответ 200** (`?days=7`, снят на сиде с демо-историей; первый и последний день включены, поэтому строк на одну больше, чем `days`):

```json
[
  { "date": "2026-11-25", "CLEAN": 5, "REVIEW": 0, "SLOP": 2 },
  { "date": "2026-11-26", "CLEAN": 3, "REVIEW": 0, "SLOP": 3 },
  { "date": "2026-11-27", "CLEAN": 5, "REVIEW": 1, "SLOP": 0 },
  { "date": "2026-11-28", "CLEAN": 2, "REVIEW": 1, "SLOP": 0 },
  { "date": "2026-11-29", "CLEAN": 2, "REVIEW": 0, "SLOP": 2 },
  { "date": "2026-11-30", "CLEAN": 4, "REVIEW": 0, "SLOP": 3 },
  { "date": "2026-12-01", "CLEAN": 2, "REVIEW": 1, "SLOP": 0 },
  { "date": "2026-12-02", "CLEAN": 6, "REVIEW": 2, "SLOP": 4 }
]
```

- **Ошибки:** 400, 401.

### Кэш статистики

`/stats/overview` и `/stats/trends` кэшируются в Redis на 60 секунд. Ключ кэша включает роль или id пользователя, период, репозиторий и номер версии `stats:v`. Номер растёт при каждом событии, которое меняет цифры: анализ завершён, пришло мнение LLM, принято решение, анализ удалён. Поэтому кэш не отдаёт устаревшие данные после решения мейнтейнера. Без Redis статистика считается при каждом запросе.

---

## Авторы и поиск

### GET /contributors/:login

Профиль автора PR по анализам, которые видит пользователь. Логин сравнивается без учёта регистра.

- **Доступ:** user.
- **Ответ 200** (снят на сиде; список `analyses` сокращён до одной строки из 12):

```json
{
  "login": "code-helper-2026",
  "avatarUrl": "https://avatars.githubusercontent.com/code-helper-2026",
  "accountAgeDays": 14,
  "totals": { "analyses": 12, "avgScore": 69.2 },
  "verdicts": { "CLEAN": 0, "REVIEW": 3, "SLOP": 9 },
  "decisions": { "PENDING": 2, "CONFIRMED_SLOP": 9, "FALSE_POSITIVE": 1, "ACCEPTED": 0 },
  "trust": null,
  "analyses": [
    {
      "id": 7,
      "prKey": "openfield/tinyparse#427",
      "title": "Fix critical memory leak in parser module",
      "authorLogin": "code-helper-2026",
      "status": "DONE",
      "trigger": "MANUAL",
      "score": 78,
      "verdict": "SLOP",
      "decision": "CONFIRMED_SLOP",
      "createdAt": "2026-12-02T18:02:41.686Z",
      "repository": { "id": 1, "fullName": "openfield/tinyparse" }
    }
  ]
}
```

Строки `analyses` — те же, что в списке анализов (часть полей опущена в примере), последние 50. `accountAgeDays` берётся из метрик последнего анализа, где он известен. `trust` — запись из списка доверия с автором записи или `null`.

- **Ошибки:** 401, 404 `NOT_FOUND` (у пользователя нет анализов этого автора — чужие анализы не раскрываются даже фактом существования).

### GET /search?q=

Глобальный поиск для командной палитры.

- **Доступ:** user. **Query:** `q` — 2–100 символов.
- Ищет без учёта регистра: анализы по заголовку и `prKey` (до 5, в области видимости пользователя), авторов по логину (до 5, по числу анализов), правила по коду и названию (до 5).
- **Ответ 200** (`?q=parser`):

```json
{
  "analyses": [
    { "id": 7, "prKey": "openfield/tinyparse#427", "title": "Fix critical memory leak in parser module", "verdict": "SLOP" },
    { "id": 2, "prKey": "openfield/tinyparse#418", "title": "Add streaming parser API", "verdict": "CLEAN" }
  ],
  "authors": [],
  "rules": []
}
```

Пример `?q=quantum`: `"authors": [{ "login": "quantum-dev-7731", "analyses": 8 }]`. Пример `?q=LLM`: в `rules` попадают `DESC_LLM_PHRASES` и `LLM_DESC_MISMATCH`.

- **Ошибки:** 400 (`q` короче 2 символов), 401.

---

## Аудит

### GET /audit

Журнал значимых действий: решения, удаления и перезапуски анализов, правки правил и списков доверия, смена ролей, подключение и правка репозиториев, установка GitHub App, выход со всех устройств, смена пароля, повторное использование refresh-токена, ретеншн. Запись делается в той же транзакции, что и само действие: если действие откатилось, записи нет.

- **Доступ:** admin.
- **Query:** `actorId`, `action` (одно из 16 действий, например `rule.update`), `entity` (`Analysis`, `Rule`, `TrustEntry`, `User`, `Repository`, `System`), `from`, `to` (даты ISO), `page`, `limit`.
- Порядок — от новых к старым. `before` и `after` хранят только изменённые поля: правка, которая ничего не меняет, записи не создаёт. Системные действия (ретеншн, вебхук установки) имеют `actor: null`.
- **Ответ 200** (`?limit=2`):

```json
{
  "data": [
    {
      "id": 5,
      "action": "analysis.rerun",
      "entity": "Analysis",
      "entityId": "17",
      "before": { "score": 14, "verdict": "CLEAN" },
      "after": null,
      "requestId": "964b48a5-8805-44a7-97b1-961ec1dc2d06",
      "createdAt": "2026-12-02T21:46:38.237Z",
      "actor": { "id": 2, "email": "maintainer@prism.local", "name": "Demo Maintainer", "role": "USER" }
    }
  ],
  "meta": { "page": 1, "limit": 2, "total": 5, "totalPages": 3 }
}
```

`requestId` совпадает с заголовком `X-Request-Id` запроса, который вызвал действие, — по нему запись находится в логах сервера.

- **Ошибки:** 400, 401, 403.

---

## Состояние системы и метрики

### GET /system/status

Панель администратора: всё, что нужно, чтобы понять, здоров ли PRism.

- **Доступ:** admin.
- **Ответ 200** (API на машине разработчика: очередь включена, GitHub в режиме фикстур):

```json
{
  "version": "0.1.0",
  "engineVersion": "1.0.0",
  "uptimeSeconds": 2,
  "githubMode": "fixtures",
  "flags": { "AUTH_REFRESH": true, "GITHUB_APP": false, "QUEUE_ENABLED": true, "LLM_ENABLED": true, "CHECK_RUNS": false, "METRICS_ENABLED": true, "DEMO_MODE": false },
  "db": "ok",
  "redis": "ok",
  "queues": {
    "analysis": { "waiting": 0, "active": 0, "delayed": 0, "failed": 0, "completed": 0, "paused": 0 },
    "llm": { "waiting": 0, "active": 0, "delayed": 0, "failed": 0, "completed": 0, "paused": 0 },
    "maintenance": { "waiting": 0, "active": 0, "delayed": 0, "failed": 0, "completed": 0, "paused": 0 }
  },
  "failedLastHour": 0,
  "webhooks": [],
  "githubRateLimit": { "core": null, "search": null },
  "llmUsage": { "provider": "openai", "model": "gemini-flash-latest", "today": 0, "limit": 200 }
}
```

- `queues` — пустой объект, если очередь выключена. `failedLastHour` — упавшие задачи анализа за час; без очереди — анализы со статусом FAILED за час из базы.
- `webhooks` — последние доставки из памяти процесса: `{ deliveryId, event, action, result, at }`.
- `githubRateLimit` — последний известный остаток лимитов GitHub из заголовков ответов (`null`, пока запросов не было).
- `llmUsage` — провайдер и модель второго мнения, сколько запросов потрачено сегодня и дневной лимит `LLM_DAILY_LIMIT`. Ключи провайдеров в ответ не попадают.
- **Ошибки:** 401, 403.

### GET /metrics

Метрики в текстовом формате Prometheus. Адрес — без префикса `/api`: `http://localhost:3000/metrics`.

- **Доступ:** открыт, как принято для Prometheus; закрывается на уровне сети или прокси. **Флаг:** `METRICS_ENABLED` (при `false` — 404 `NOT_FOUND`).
- **Метрики PRism:**

| Метрика | Тип | Метки | Что считает |
|---|---|---|---|
| `http_request_duration_seconds` | histogram | `method`, `route`, `status` | Длительность запросов к API; `route` — шаблон маршрута (`/api/contributors/:login`), а не конкретный адрес, чтобы число рядов не росло |
| `prism_analyses_total` | counter | `verdict`, `trigger` | Завершённые анализы |
| `prism_analysis_duration_seconds` | histogram | `trigger` | Время анализа от старта до DONE |
| `prism_queue_jobs` | gauge | `queue`, `state` | Задачи в очередях BullMQ; считается в момент запроса `/metrics` |
| `prism_github_errors_total` | counter | `kind` (`not_found`, `rate_limited`, `unavailable`) | Ошибки обращения к GitHub |
| `prism_llm_requests_total` | counter | `status` (`done`, `cached`, `failed`, `limited`) | Итоги второго мнения LLM |
| `prism_webhooks_total` | counter | `result` | Доставки вебхуков по результату обработки |

Плюс стандартные метрики процесса Node.js от `prom-client` (`process_cpu_seconds_total`, `nodejs_heap_size_used_bytes`, задержка event loop и другие).

- **Фрагмент ответа** (после одного ручного анализа с вердиктом REVIEW и cached-мнением LLM):

```text
# HELP http_request_duration_seconds Длительность HTTP-запросов к API
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_count{method="POST",route="/api/rules/simulate",status="200"} 1
http_request_duration_seconds_count{method="GET",route="/api/contributors/:login",status="200"} 1
# HELP prism_queue_jobs Задачи в очередях BullMQ по состоянию
# TYPE prism_queue_jobs gauge
prism_queue_jobs{queue="analysis",state="waiting"} 0
prism_queue_jobs{queue="llm",state="waiting"} 0
# HELP prism_llm_requests_total Итоги второго мнения LLM
# TYPE prism_llm_requests_total counter
prism_llm_requests_total{status="cached"} 1
prism_analyses_total{verdict="REVIEW",trigger="MANUAL"} 1
```

Счётчики живут в памяти процесса API и обнуляются при перезапуске; Prometheus учитывает это сам (`rate()` и `increase()` понимают сброс счётчика). В режиме очереди анализы выполняет воркер, а считает их API по событиям BullMQ, поэтому достаточно опрашивать один процесс.

---

## Демо

### GET /demo/analyses

Шесть эталонных анализов PR из фикстур, строки как в списке анализов.

- **Доступ:** guest.
- **Ответ 200:** массив; на свежей базе скоры — 8 CLEAN, 14 CLEAN, 41 REVIEW, 66 SLOP, 78 SLOP, 72 SLOP. Эталоны считает настоящий движок при сиде, поэтому изменение весов правил и списков доверия меняет их при следующем запуске сида.

### GET /demo/analyses/:id

Полный отчёт эталона без данных о людях: `createdBy`, `decidedBy` и `notes` равны `null`.

- **Доступ:** guest. **Ошибки:** 400, 404 `NOT_FOUND` (анализ не эталонный или не существует).

## GitHub App

Три эндпоинта за флагом `GITHUB_APP`: при `false` каждый отвечает 404 `FEATURE_DISABLED`. Как создать приложение и получить живые вебхуки — [`docs/github-app.md`](github-app.md). Примеры ниже сняты с API, запущенного с `GITHUB_APP=true` в режиме фикстур.

### GET /github/install-url

Ссылка на установку приложения. `state` — JWT на 10 минут с id пользователя, `purpose: "install"` и аудиторией `prism:install`; по нему callback узнает, кому привязать репозитории.

- **Доступ:** user. **Флаг:** `GITHUB_APP`.

```bash
curl http://localhost:3000/api/github/install-url -H "Authorization: Bearer $TOKEN"
```

- **Ответ 200:**

```json
{ "url": "https://github.com/apps/prism-local-check/installations/new?state=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJwdXJwb3NlIjoiaW5zdGFsbCIs..." }
```

- **Ошибки:** 401, 404 `FEATURE_DISABLED`.

### GET /github/callback

Setup URL приложения: сюда GitHub перенаправляет **браузер** после установки или изменения установки. Токена в запросе нет, пользователь определяется по `state`. Ответ — всегда редирект в кабинет, кроме нечислового `installation_id`.

- **Доступ:** guest (проверяется `state`). **Флаг:** `GITHUB_APP`.
- **Query:** `installation_id` (число), `setup_action` (`install`, `update`, `request`), `state`.
- **Ответ 302**, заголовок `Location`:

| Ситуация | Location |
|---|---|
| Успех: репозитории установки привязаны, аудит `github.installation` | `APP_URL/app/repositories?installed=2` |
| `state` неверный, истёк, чужой или пользователь удалён | `APP_URL/app/repositories?install=error&code=INVALID_STATE` |
| `setup_action=request`: установка ждёт одобрения владельца организации | `APP_URL/app/repositories?install=requested` |
| Нет `installation_id` | `APP_URL/app/repositories?install=error&code=NO_INSTALLATION` |

```bash
curl -i "http://localhost:3000/api/github/callback?installation_id=1&state=garbage"
# HTTP/1.1 302 Found
# Location: http://localhost:5173/app/repositories?install=error&code=INVALID_STATE
```

- **Ошибки:** 400 `VALIDATION_ERROR` (нечисловой `installation_id`), 404 `FEATURE_DISABLED`.

### POST /webhooks/github

Приём доставок GitHub. Тело читается сырыми байтами, подпись `X-Hub-Signature-256` (HMAC-SHA256 тела с `GITHUB_WEBHOOK_SECRET`) проверяется до разбора JSON и до проверки остальных заголовков. Лимит запросов на IP сюда не действует, защита — подпись.

- **Доступ:** GitHub (подпись). **Флаг:** `GITHUB_APP`.
- **Заголовки:** `Content-Type: application/json`, `X-GitHub-Event`, `X-GitHub-Delivery`, `X-Hub-Signature-256: sha256=<hex>`.
- **Ответы** (сняты с API; время — от отправки до ответа на локальной машине):

| Запрос | Статус | Тело |
|---|---|---|
| Подделанная подпись | 401, 20 мс | `{ "error": { "code": "INVALID_SIGNATURE", "message": "Подпись вебхука не совпадает", "requestId": "16478a5a-..." } }` |
| `ping` | 200, 7 мс | `{ "pong": true, "hookId": 4242 }` |
| `pull_request` `opened`, репозиторий подключён | **202**, 79 мс | `{ "analysisId": 13 }` |
| Тот же `X-GitHub-Delivery` ещё раз | 200, 4 мс | `{ "duplicate": true }` |
| Новая доставка того же коммита | 200 | `{ "duplicate": true, "analysisId": 13 }` |
| Репозиторий не подключён | 200 | `{ "ignored": "repository_not_connected" }` |
| Автоанализ выключен / черновик / `closed` | 200 | `{ "ignored": "auto_analyze_disabled" }`, `"draft"`, `"action_closed"` |
| `installation` `created` | 200 | `{ "linked": 1 }` |
| `installation` `deleted` | 200 | `{ "unlinked": 2 }` |
| `installation_repositories` | 200 | `{ "linked": 1, "unlinked": 0 }` |
| Другое событие | 200 | `{ "ignored": "event_star" }` |

Анализ из вебхука: `trigger: "WEBHOOK"`, `createdById: null`, виден владельцу репозитория и админам. Через секунду после 202 из примера выше: `{ "id": 13, "status": "DONE", "trigger": "WEBHOOK", "score": 41, "verdict": "REVIEW", "prKey": "openfield/tinyparse#421" }`.

Подпись для своих проверок:

```bash
BODY='{"zen":"Keep it logically awesome.","hook_id":4242}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$GITHUB_WEBHOOK_SECRET" | cut -d' ' -f2)"
curl -X POST http://localhost:3000/api/webhooks/github \
  -H "Content-Type: application/json" -H "X-GitHub-Event: ping" \
  -H "X-GitHub-Delivery: $(uuidgen)" -H "X-Hub-Signature-256: $SIG" -d "$BODY"
```

- **Ошибки:** 400 `VALIDATION_ERROR` (нет тела, не тот `Content-Type`, нет `X-GitHub-Event` или `X-GitHub-Delivery`), 400 `INVALID_JSON`, 401 `INVALID_SIGNATURE`, 404 `FEATURE_DISABLED`, 503 `QUEUE_UNAVAILABLE` (очередь включена, Redis лежит; доставка не помечается обработанной, GitHub может переотправить).
