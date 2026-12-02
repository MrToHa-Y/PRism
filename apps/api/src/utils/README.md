# apps/api/src/utils — маленькие общие помощники

Функции без состояния, которые нужны в нескольких сервисах. Ни одна из них не обращается к базе.

| Файл            | Функции                                                                                                                        | Где используется                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `HttpError.js`  | `HttpError`, фабрики `badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`, `tooMany`, `badGateway`, `unavailable` | Сервисы и middleware бросают ошибки с кодом    |
| `publicUser.js` | `publicUserSelect`, `toPublicUser(user)`                                                                                       | Любая выдача пользователя наружу               |
| `crypto.js`     | `randomToken`, `sha256`, `hmacSha256`, `safeEqual`                                                                             | Refresh-токены, подписи вебхуков, state GitHub |
| `pagination.js` | `toSkipTake`, `buildMeta`                                                                                                      | Все списки с пагинацией                        |
| `cookies.js`    | `setRefreshCookie`, `clearRefreshCookie`, `REFRESH_COOKIE`                                                                     | Вход, refresh, выход                           |
| `time.js`       | `daysBetween`, `startOfDayUtc`, `addDays`, `parseDuration`                                                                     | Правила, статистика, сроки токенов             |

## HttpError.js

Сервис не знает про `res`, он только бросает ошибку. Остальное делает `errorHandler`:

```js
throw conflict("EMAIL_TAKEN", "Этот email уже зарегистрирован")
throw notFound("PR_NOT_FOUND", "Пул-реквест не найден")
throw forbidden()
```

У каждой фабрики есть код и сообщение по умолчанию, их можно переопределить. Третий аргумент `details` — дополнительные данные для клиента (например, `{ analysisId }` при повторном анализе, чтобы фронтенд показал кнопку «Открыть отчёт»).

## publicUser.js

`passwordHash` не должен попасть ни в один ответ. Поэтому выдача пользователя всегда идёт через одно из двух:

- `publicUserSelect` (id, email, name, role, githubLogin, lastLoginAt, createdAt) — для `select` в Prisma: база даже не возвращает хеш, в том числе во вложенных объектах (`createdBy: { select: publicUserSelect }`);
- `toPublicUser(user)` — когда объект уже загружен целиком: копирует только безопасные поля.

## crypto.js

- `randomToken(32)` — 32 случайных байта в base64url (43 символа), подходит для URL и cookie.
- `sha256(value)` — хеш в hex. Refresh-токены хранятся в базе только как хеш: утечка базы не даёт рабочих токенов.
- `hmacSha256(secret, data)` — подпись: так GitHub подписывает вебхуки.
- `safeEqual(a, b)` — сравнение за постоянное время через `crypto.timingSafeEqual`. Обычное `===` останавливается на первом несовпавшем символе, и по времени ответа можно подбирать подпись. Разная длина и не-строки дают `false` без исключения.

## pagination.js

`toSkipTake({ page: 3, limit: 25 })` → `{ skip: 50, take: 25 }` для Prisma. `buildMeta({ page, limit, total })` → `{ page, limit, total, totalPages }` для ответа `{ data, meta }`.

## cookies.js

Refresh-токен живёт в cookie `prism_rt` с флагами:

- `httpOnly` — JavaScript страницы не может прочитать cookie, XSS не украдёт токен;
- `secure` в `production` — только по HTTPS;
- `sameSite: "strict"` — браузер не отправит cookie с чужого сайта;
- `path: "/api/auth"` — cookie уходит только на эндпоинты авторизации, а не с каждым запросом.

`clearRefreshCookie` использует те же опции: браузер удаляет cookie, только если совпадают `path` и остальные атрибуты.

Срок cookie (`expires`) совпадает со сроком токена в базе: браузер сам выбросит cookie, когда токен истечёт. Сам токен в ответах JSON не появляется никогда, только в `Set-Cookie`; логгер скрывает заголовки `Cookie` и `Set-Cookie`.

## time.js

- `daysBetween(from, to)` — полные сутки между датами (возраст аккаунта автора).
- `startOfDayUtc(date)`, `addDays(date, n)` — границы дней для статистики и графиков.
- `parseDuration("15m")` → `900` секунд: так читаются `ACCESS_TOKEN_TTL` и похожие настройки.
