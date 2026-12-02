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

| Маршрут           | Контроллер | Ответ                                                                       |
| ----------------- | ---------- | --------------------------------------------------------------------------- |
| `GET /api/health` | `health`   | 200 `{ status: "ok", version, uptimeSeconds }`                              |
| `GET /api/ready`  | `ready`    | 200 `{ status: "ready", db, redis }` или 503 `{ status: "not_ready", ... }` |
| `GET /api/config` | `config`   | 200 `{ flags, githubMode, version, demoMode, appSlug }`                     |

**health и ready — разные вопросы.** `health` отвечает «процесс жив?» и не трогает базу: Docker по нему решает, перезапускать ли контейнер. Если бы health проверял базу, падение PostgreSQL заставило бы Docker бесконечно перезапускать исправный API. `ready` отвечает «готов ли обслуживать запросы?»: проверяет базу и Redis, балансировщик по нему решает, слать ли трафик.

`GET /api/system/status` (для админа) появится в Фазе 12, после авторизации и очередей.

## auth.routes.js + auth.controller.js

| Маршрут                    | Цепочка                                                           | Ответ                                                       |
| -------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------- |
| `POST /api/auth/register`  | `registerLimiter` → `validate(registerBody)` → `register`         | 201 publicUser                                              |
| `POST /api/auth/login`     | `loginLimiter` → `validate(loginBody)` → `login`                  | 200 `{ accessToken, tokenType: "Bearer", expiresIn, user }` |
| `GET /api/auth/me`         | `requireAuth` → `me`                                              | 200 publicUser                                              |
| `PATCH /api/auth/password` | `requireAuth` → `validate(changePasswordBody)` → `changePassword` | 204                                                         |

Лимитер стоит **до** валидации, чтобы даже кривые запросы считались попытками. Демо-вход, refresh, выход и сессии появятся в следующих фазах.

## users.routes.js + users.controller.js

| Маршрут                                | Доступ | Ответ                                              |
| -------------------------------------- | ------ | -------------------------------------------------- |
| `GET /api/users?q=&role=&page=&limit=` | admin  | 200 `{ data: [publicUser + analysesCount], meta }` |
| `PATCH /api/users/me`                  | user   | 200 publicUser                                     |
| `PATCH /api/users/:id/role`            | admin  | 200 publicUser                                     |

Порядок middleware для админских маршрутов: `requireAuth` (кто ты? иначе 401) → `requireRole("ADMIN")` (можно ли тебе? иначе 403) → `validate` (корректны ли данные? иначе 400). Поэтому гость всегда получает 401, а обычный пользователь — 403, даже если прислал мусор.

`index.js` подключает `apiLimiter` (600 запросов за 15 минут с IP) ко всем маршрутам `/api`, кроме `/health` и `/ready`: их часто опрашивают Docker и мониторинг.
