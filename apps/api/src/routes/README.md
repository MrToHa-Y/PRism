# apps/api/src/routes и controllers — маршруты и контроллеры

Запрос проходит по цепочке **routes → middleware → controllers → services**:

- `routes/*.routes.js` описывает «метод + путь → middleware → контроллер». Больше ничего.
- `controllers/*.controller.js` берёт `req.valid` и `req.user`, вызывает сервис и отдаёт статус. Бизнес-логики в контроллерах нет.
- `services/*.service.js` содержит логику и работу с базой. Сервис ничего не знает про HTTP и при ошибке бросает `HttpError`.

Благодаря такому делению сервис можно вызвать из воркера, сида или теста без Express, а контроллер остаётся в несколько строк.

## routes/index.js

`createRouter()` собирает все роутеры в один, `app.js` монтирует его на `/api`. Каждый следующий роутер подключается одной строкой `router.use(...)`.

Когда появятся анализы, важен порядок: `/analyses/stream-ticket` и `/analyses/events` объявляются **раньше** `/analyses/:id`, иначе Express примет `events` за `:id`.

## system.routes.js + system.controller.js

| Маршрут | Контроллер | Ответ |
|---|---|---|
| `GET /api/health` | `health` | 200 `{ status: "ok", version, uptimeSeconds }` |
| `GET /api/ready` | `ready` | 200 `{ status: "ready", db, redis }` или 503 `{ status: "not_ready", ... }` |
| `GET /api/config` | `config` | 200 `{ flags, githubMode, version, demoMode, appSlug }` |

**health и ready — разные вопросы.** `health` отвечает «процесс жив?» и не трогает базу: Docker по нему решает, перезапускать ли контейнер. Если бы health проверял базу, падение PostgreSQL заставило бы Docker бесконечно перезапускать исправный API. `ready` отвечает «готов ли обслуживать запросы?»: проверяет базу и Redis, балансировщик по нему решает, слать ли трафик.

`GET /api/system/status` (для админа) появится в Фазе 12, после авторизации и очередей.
