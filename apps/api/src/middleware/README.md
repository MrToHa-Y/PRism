# apps/api/src/middleware — промежуточные обработчики Express

Middleware — функция `(req, res, next)`, которая стоит между запросом и контроллером. Она может дополнить запрос (`req.id`, `req.valid`), остановить его ошибкой (`next(error)`) или пропустить дальше (`next()`).

| Файл | Что делает | Готов с фазы |
|---|---|---|
| `requestId.js` | Присваивает каждому запросу ID | 3 |
| `validate.js` | Проверяет params, query и body Zod-схемами | 3 |
| `requireFlag.js` | Закрывает эндпоинт выключенного модуля | 3 |
| `notFound.js` | Отвечает 404 на неизвестный маршрут | 3 |
| `errorHandler.js` | Превращает любую ошибку в ответ единого формата | 3 |
| `requireAuth.js`, `requireRole.js` | Проверка JWT и роли | 4 |
| `rateLimit.js` | Лимиты запросов | 4 |
| `originCheck.js` | Защита cookie-эндпоинтов от CSRF | 9 |
| `webhookRaw.js` | Сырое тело для проверки подписи вебхука | 10 |

## Порядок в app.js

```
requestId → pino-http → helmet → cors → express.json → cookieParser → /api роуты → /api/docs → notFound → errorHandler
```

Порядок важен: `requestId` стоит первым, чтобы ID был в каждой строке лога; `notFound` и `errorHandler` — последними, чтобы ловить всё, что не обработали раньше.

## requestId.js

Если клиент прислал заголовок `X-Request-Id` и он похож на ID (8–128 символов из `A-Z a-z 0-9 . _ -`), используем его. Иначе генерируем `crypto.randomUUID()`. ID кладётся в `req.id`, возвращается в заголовке ответа `X-Request-Id`, попадает в каждую строку лога (`pino-http` берёт его через `genReqId`) и в тело каждой ошибки. Пользователь присылает `requestId` из ошибки, и по нему в логах находится весь путь запроса.

Проверка формата нужна, чтобы через заголовок нельзя было записать в лог мусор или переводы строк.

## validate.js

```js
router.get("/analyses/:id", validate({ params: idParam }), controller.getById)
```

`validate({ params, query, body })` проверяет перечисленные части запроса схемами из `@prism/shared` и кладёт результат в `req.valid`. Контроллер читает только `req.valid`: там уже преобразованные данные (`"7"` → `7`, значения по умолчанию подставлены, лишние поля отклонены `.strict()`).

Почему `req.valid`, а не перезапись `req.query`: в Express 5 `req.query` — геттер, присвоить ему новое значение нельзя.

Если данные не прошли проверку, схема бросает `ZodError`. Express 5 сам передаёт исключение из middleware в `errorHandler`, и клиент получает 400 `VALIDATION_ERROR` со списком полей.

## requireFlag.js

```js
router.post("/webhooks/github", requireFlag("GITHUB_APP"), controller.receive)
```

Если флаг выключен, отвечает 404 `FEATURE_DISABLED`: для клиента эндпоинта как будто нет. Имя флага проверяется при создании middleware, то есть при старте сервера, поэтому опечатка не останется незамеченной.

## notFound.js

Стоит после всех маршрутов. Сюда доходят только запросы, которые никто не обработал: отвечаем 404 `NOT_FOUND` с методом и путём в сообщении.

## errorHandler.js

Единственное место, где ошибка превращается в HTTP-ответ. Формат всегда один:

```json
{ "error": { "code": "NOT_FOUND", "message": "Маршрут GET /api/nope не найден", "requestId": "5b65d707-..." } }
```

`toErrorShape(error)` по типу ошибки выбирает статус и код:

| Ошибка | Статус | code |
|---|---|---|
| `HttpError` (наши фабрики) | свой | свой |
| `ZodError` | 400 | `VALIDATION_ERROR`, в `details` — поле и сообщение |
| Битый JSON в теле | 400 | `INVALID_JSON` |
| Тело больше 1 МБ | 400 | `VALIDATION_ERROR` |
| `TokenExpiredError` / `JsonWebTokenError` | 401 | `TOKEN_EXPIRED` / `UNAUTHORIZED` |
| Prisma `P2002` (уникальность) | 409 | `CONFLICT`, в `details` — поля |
| Prisma `P2003` (внешний ключ) | 409 | `CONFLICT_RELATION` |
| Prisma `P2025` (запись не найдена) | 404 | `NOT_FOUND` |
| Prisma `P1001`, `P1002`, `P1017`, ошибка инициализации | 503 | `DB_UNAVAILABLE` |
| Всё остальное | 500 | `INTERNAL_ERROR` |

Для 500 клиент получает общее сообщение без технических деталей, а полная ошибка со стеком пишется в лог вместе с `requestId`. Так внутренности сервера (SQL, пути, строки подключения) не утекают наружу.

Если заголовки ответа уже отправлены (например, оборвался поток SSE), обработчик передаёт ошибку стандартному обработчику Express, который закрывает соединение.

Обработчик ошибок в Express отличается от обычного middleware четырьмя аргументами `(error, req, res, next)`. Благодаря Express 5 асинхронные ошибки (`await` внутри контроллера) доходят сюда сами, без обёрток `asyncHandler`.
