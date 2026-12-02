# Архитектура PRism

PRism — монорепозиторий на npm workspaces из трёх пакетов и инфраструктуры в Docker.

| Пакет             | Что внутри                                                                             |
| ----------------- | -------------------------------------------------------------------------------------- |
| `apps/api`        | REST API на Express 5, движок правил, конвейер анализа, Prisma 6, воркер очереди       |
| `apps/web`        | Веб-кабинет на React + Vite                                                            |
| `packages/shared` | Общие Zod-схемы, перечисления, веса правил, разбор ссылок на PR — для API и фронтенда |

## Общая схема

```mermaid
flowchart LR
  subgraph client["Браузер"]
    web["apps/web<br/>React + Vite"]
    swagger["Swagger UI<br/>/api/docs"]
  end

  subgraph api["apps/api (Node.js 24, Express 5)"]
    direction TB
    mw["middleware<br/>requestId · helmet · CORS · лимиты<br/>requireAuth · requireRole · validate"]
    routes["routes → controllers"]
    services["services<br/>analysis · repository · rule · trust · simulation<br/>stats · contributor · search · comment · audit · access"]
    runner["analysis-runner<br/>FETCHING → ANALYZING → SAVING → LLM → DONE"]
    analyzer["analyzer<br/>context · 20 правил · engine · scoring · traces"]
    mw --> routes --> services --> runner --> analyzer
  end

  subgraph integrations["Интеграции"]
    gh["GitHub-клиент<br/>fixtures | live (Octokit)"]
    llm["LLM-провайдер<br/>cached | Gemini | Claude | Ollama"]
  end

  shared["packages/shared<br/>Zod-схемы, веса, перечисления"]
  db[("PostgreSQL 17<br/>Prisma 6")]
  redis[("Redis 7<br/>очередь, билеты SSE, лимиты, кэш статистики")]
  worker["worker<br/>BullMQ"]
  github(("GitHub API"))

  web -- "HTTPS JSON, Bearer JWT" --> mw
  swagger --> mw
  runner --> gh --> github
  runner --> llm
  services --> db
  runner --> db
  worker -- "тот же runAnalysisPipeline" --> runner
  services -- "enqueueAnalysis" --> redis
  redis -- "задачи" --> worker
  redis -- "QueueEvents → hub → SSE" --> mw
  shared -. "схемы запросов и ответов" .-> web
  shared -. "валидация и OpenAPI" .-> api
```

Сплошные стрелки работают сейчас. Пунктиром показаны общие схемы `packages/shared`.

## Очередь и живой статус (фаза 8)

```mermaid
sequenceDiagram
  participant B as Браузер
  participant A as API
  participant R as Redis
  participant W as Воркер
  B->>A: POST /api/analyses
  A->>R: add analyze-pr, jobId = prKey@headSha
  A-->>B: 201 { status: QUEUED } за десятки мс
  B->>A: POST /api/analyses/42/stream-ticket
  A->>R: SET sse:ticket:… EX 30
  A-->>B: 201 { ticket }
  B->>A: GET /api/analyses/42/events?ticket=…
  A->>R: GETDEL sse:ticket:…
  A-->>B: event: snapshot
  R->>W: задача
  W->>R: updateProgress({ stage })
  R->>A: QueueEvents progress
  A-->>B: event: status (FETCHING, ANALYZING, SAVING, DONE)
  W->>R: completed
  R->>A: QueueEvents completed
  A-->>B: event: done, event: llm, поток закрыт
```

Воркер не знает о браузерах: события идут через Redis к API, у которого открыты SSE-соединения. Поэтому воркеров может быть несколько. Матрица деградации и повторы описаны в [`apps/api/src/queue/README.md`](../apps/api/src/queue/README.md), билеты и формат событий — в [`apps/api/src/realtime/README.md`](../apps/api/src/realtime/README.md).

## Refresh-ротация (фаза 9)

```mermaid
sequenceDiagram
  participant B as Браузер
  participant A as API
  participant D as PostgreSQL
  B->>A: POST /api/auth/login
  A->>D: RefreshToken { sha256(t1), familyId F }
  A-->>B: access (15 мин) + Set-Cookie prism_rt=t1
  Note over B: access истёк → 401 TOKEN_EXPIRED
  B->>A: POST /api/auth/refresh (cookie t1, Origin)
  A->>D: t1.usedAt = now, создать t2 в семье F
  A-->>B: новый access + Set-Cookie prism_rt=t2
  Note over B,A: злоумышленник предъявляет украденный t1
  B->>A: POST /api/auth/refresh (cookie t1)
  A->>D: отозвать всю семью F, аудит auth.token_reuse
  A-->>B: 401 TOKEN_REUSE, cookie очищена
```

В базе хранится только хеш токена. Семья — это одно устройство: вход создаёт новую семью, refresh продолжает её. Повтор использованного токена означает, что токен есть у двух сторон, поэтому семья отзывается целиком. Окно 10 секунд не даёт принять за кражу две вкладки, обновившиеся одновременно. Подробно — [`apps/api/src/services/README.md`](../apps/api/src/services/README.md#tokenservicejs--refresh-токены-и-сессии).

## Вебхуки GitHub App (фаза 10)

```mermaid
sequenceDiagram
  participant G as GitHub
  participant S as smee.io / прокси
  participant A as API
  participant R as Redis
  participant D as PostgreSQL
  participant W as Воркер
  G->>S: pull_request opened (подпись, X-GitHub-Delivery)
  S->>A: POST /api/webhooks/github (те же заголовки и тело)
  A->>A: HMAC-SHA256 тела, timingSafeEqual
  alt подпись не совпала
    A-->>S: 401 INVALID_SIGNATURE
  end
  A->>R: SET webhook:<delivery> NX EX 86400
  alt доставка уже была
    A-->>S: 200 { duplicate: true }
  end
  A->>D: репозиторий по githubRepoId / fullName
  A->>D: Analysis { trigger: WEBHOOK, createdById: null }
  A->>R: задача analyze-pr, LPUSH webhooks:recent
  A-->>S: 202 { analysisId } за десятки мс
  W->>G: PR, файлы, автор (токен установки)
  W->>D: сигналы, скор, вердикт, DONE
  W->>G: Check Run, conclusion: neutral (если включён)
```

Маршрут вебхука подключён раньше `express.json()`: подпись считается от исходных байтов. GitHub ждёт ответ не дольше 10 секунд, поэтому API только записывает анализ и ставит задачу, а GitHub и правила работают в воркере. Без очереди тот же конвейер запускается через `setImmediate` после ответа. Установка приложения связывает репозитории с пользователем через подписанный `state` в Setup URL: этот переход делает браузер, и access-токена в нём нет. Подробно — [`apps/api/src/services/README.md`](../apps/api/src/services/README.md#webhookservicejs) и [`docs/github-app.md`](github-app.md).

## Второе мнение LLM с очередью (фаза 11)

```mermaid
sequenceDiagram
  participant W as Воркер: analysis
  participant Q as Redis: очередь llm
  participant L as Воркер: llm
  participant P as Gemini / Claude / Ollama / cached
  participant DB as PostgreSQL
  participant A as API (QueueEvents → SSE)
  W->>DB: сигналы правил, score 33, status DONE, llmStatus PENDING
  W->>Q: llm-opinion { analysisId } (jobId llm-<id>-<sha>)
  A-->>A: event: done (скор правил сразу)
  L->>DB: кэш? бюджет?
  L->>P: один запрос
  P-->>L: { claimsMatchDiff: false, confidence: 0.53 }
  L->>DB: сигнал LLM_DESC_MISMATCH +8, score = max(33, 41), llmStatus DONE
  L->>L: обновить Check Run
  A-->>A: event: llm { score: 41 }, поток закрыт
```

LLM — самая медленная и самая хрупкая часть анализа, поэтому она не задерживает отчёт: с очередью скор правил виден сразу, мнение приходит отдельной задачей. Ответ модели может только добавить баллы. Сбой, таймаут или мусорный ответ дают `llmStatus = FAILED`, исчерпанная квота — `LIMITED`; скор правил остаётся. Подробно — [`apps/api/src/integrations/llm/README.md`](../apps/api/src/integrations/llm/README.md).

## Аналитика, аудит и наблюдаемость (фаза 12)

```mermaid
flowchart LR
  subgraph write["События, меняющие цифры"]
    done["анализ DONE"]
    llmop["мнение LLM"]
    decide["решение мейнтейнера"]
    del["удаление анализа"]
  end
  ver[("Redis: stats:v")]
  cache[("Redis: stats:overview|trends:…:v N<br/>TTL 60 с")]
  stats["stats.service<br/>overview · trends"]
  sql[("PostgreSQL<br/>generate_series по дням")]
  done & llmop & decide & del -- "INCR" --> ver
  stats -- "ключ с текущей версией" --> cache
  cache -- "промах" --> stats --> sql
```

- **Кэш статистики с версией.** Ключ кэша содержит номер версии `stats:v`. Любое событие, которое меняет цифры, делает `INCR`: новые запросы идут по новым ключам, старые истекают сами через 60 секунд. Удалять ключи по шаблону не нужно. Без Redis статистика считается напрямую.
- **Симулятор весов** пересчитывает до 2000 недавних анализов в памяти по сохранённым `strength` сигналов той же формулой, что и движок. GitHub и движок не вызываются, поэтому на 145 анализах ответ приходит примерно за 160 мс. «До» и «после» оба пересчитываются, чтобы показать эффект ровно одной правки.
- **Аудит.** Все 16 действий пишутся в `AuditLog` в транзакции самого действия; хранятся только изменённые поля, правка без изменений записи не создаёт. Лента — `GET /audit` для админа.
- **Профиль автора и поиск** работают только по анализам в области видимости пользователя: чужие анализы не раскрываются даже числом.

### Метрики и статус

```mermaid
flowchart LR
  prom(("Prometheus")) -- "GET /metrics" --> api
  subgraph api["процесс API"]
    http["httpMetrics<br/>все запросы"]
    runner["runAnalysisPipeline<br/>(без очереди)"]
    events["QueueEvents<br/>analysis · llm"]
    gh["live GitHub-клиент"]
    wh["webhook.service"]
    reg["registry prom-client"]
    http & runner & events & gh & wh --> reg
  end
  worker["воркер<br/>recordMetrics: false"] -- "события BullMQ" --> events
  reg -- "collect(): getJobCounts" --> redis[("Redis")]
```

Метрики отдаёт только процесс API. Воркер анализирует, но не считает: его счётчики Prometheus не опрашивает, а учёт в двух процессах удвоил бы цифры. Поэтому API считает анализы из очереди по событиям BullMQ. `GET /system/status` собирает для админа состояние базы, Redis и очередей, упавшие задачи за час, последние вебхуки, остаток лимитов GitHub и расход LLM за день.

### Ретеншн и демо-история

Раз в сутки (03:00 UTC) задача ретеншна удаляет анализы старше `RETENTION_DAYS` без решения и не эталонные, а также старые refresh-токены, и пишет итог в аудит. Анализы с решением остаются: на них держится точность правил.

Сид создаёт детерминированную историю за 60 дней (около 270 анализов, генератор `mulberry32(2026)`): дашборд, тренды, точность правил и симулятор на свежей базе показывают правдоподобные данные. Подробности — [`apps/api/prisma/README.md`](../apps/api/prisma/README.md).

## Слои API

Запрос проходит слои строго сверху вниз, и каждый слой знает только о нижнем:

1. **middleware** — общая обработка любого запроса: `requestId` (идентификатор в заголовке и логах), `helmet`, CORS, лимиты запросов, разбор JSON. Для защищённых маршрутов: `requireAuth` (401), `requireRole` (403), `validate` (400 по Zod-схеме из `@prism/shared`).
2. **routes** — таблица «метод + путь → цепочка middleware → контроллер».
3. **controllers** — достают `req.valid` и `req.user`, вызывают сервис, выбирают HTTP-статус. Логики нет.
4. **services** — бизнес-правила и работа с базой. Не знают про HTTP; ошибку сообщают через `HttpError` с кодом (`ANALYSIS_EXISTS`, `FORBIDDEN`…), её превращает в ответ единый обработчик ошибок.
5. **analyzer** — чистые функции без базы и сети: контекст PR на входе, сигналы и скор на выходе. Поэтому 20 правил и формулу проверяют быстрые юнит-тесты.

Благодаря такому делению один и тот же сервис вызывают контроллер, сид, тесты и воркер очереди.

## Как выполняется анализ

```mermaid
sequenceDiagram
  autonumber
  actor M as Мейнтейнер
  participant API as POST /api/analyses
  participant S as analysis.service
  participant R as analysis-runner
  participant G as GitHub-клиент
  participant E as analyzer
  participant L as LLM-провайдер
  participant DB as PostgreSQL

  M->>API: { prUrl } + Bearer JWT
  API->>S: createManual(user, body)
  S->>G: getPull(owner, repo, number)
  S->>DB: найти или создать Repository, создать Analysis
  Note over S,DB: повтор того же коммита → P2002 → 409 ANALYSIS_EXISTS
  S->>R: runAnalysisPipeline(id)
  R->>DB: stage = FETCHING
  R->>G: PR, файлы, коммиты, автор, активность
  R->>DB: stage = ANALYZING
  R->>DB: статус доверия автора, включённые правила
  R->>E: runEngine(ctx, rules) и computeScore
  R->>DB: stage = SAVING, сигналы и скор одной транзакцией
  R->>L: заголовок, описание, коммиты, сжатый дифф в <<<PR_DATA … PR_DATA>>>
  Note over R,L: сначала кэш по headSha и модели, затем дневной бюджет; один запрос, 429 → LIMITED
  L-->>R: { claimsMatchDiff, confidence, reasons }
  R->>DB: сигнал LLM, score = max(старый, новый), stage = DONE
  S-->>API: полный отчёт
  API-->>M: 201 { score: 78, verdict: "SLOP", signals: [...] }
```

Ключевые свойства:

- **Объяснимость.** Скор — сумма баллов правил, у каждого сигнала есть доказательство (`evidence`) и совет (`howToAvoid`). Отчёт показывает и несработавшие правила.
- **LLM только повышает скор.** Ответ модели — дополнительный сигнал, итог берётся как `max`. Текст описания, который пытается «уговорить» модель, не снизит оценку правил; отдельное правило `PROMPT_INJECTION` такие попытки ищет.
- **Ошибки не ломают анализ.** Исключение в одном правиле даёт сигнал `ERROR`, остальные правила считаются. Сбой LLM даёт `llmStatus = FAILED` при готовом скоре. Сбой GitHub переводит анализ в `FAILED` с понятным кодом.
- **Режим фикстур.** Клиент GitHub в режиме `fixtures` читает сохранённые ответы из `apps/api/fixtures/github`, а LLM-провайдер `cached` — сохранённые мнения. Проект полностью работает без интернета и ключей, на этом построены тесты, сид и демо.

## Данные

Восемь моделей Prisma, центральная — `Analysis` с сигналами `AnalysisSignal`. ER-диаграмма и объяснение связей — в [`er-diagram.md`](er-diagram.md).

- Дифф в базе не хранится: в `metrics` только числа, в `evidence` — короткие цитаты.
- Сохраняются и сила сигнала (`strength`, 0–1), и баллы (`points`): симулятор весов (фаза 12) пересчитывает скор без обращения к GitHub.
- Каждое изменение настроек, решение и удаление пишется в `AuditLog` в той же транзакции.

## Безопасность

- Пароли — bcrypt; `passwordHash` не выбирается из базы (`publicUserSelect`), а тестовый помощник `api()` проверяет каждый ответ на отсутствие секретных полей.
- Access JWT с алгоритмом HS256 и аудиторией `prism:access`; роль берётся из токена.
- Доступ к анализам и репозиториям собран в `access.service.js`: списки фильтруются условием `where`, чужой ресурс даёт 403.
- Все входные данные проверяются Zod-схемами со `.strict()`: лишнее поле, например `role` при регистрации или `createdById` при анализе, даёт 400.
- Лимиты: вход — 10 попыток за 15 минут, регистрация — 5 в час, анализы — 30 в час на пользователя, общий — 600 запросов за 15 минут.

## Документация API

OpenAPI 3.1 строится из тех же Zod-схем, которыми API проверяет запросы: Swagger UI — `/api/docs`, JSON — `/api/docs.json`. Тест `contract.test.js` требует, чтобы каждый маршрут был описан и реальные ответы проходили схемы. Справочник с примерами — [`api.md`](api.md).
