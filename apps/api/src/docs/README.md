# apps/api/src/docs — OpenAPI и Swagger UI

`openapi.js` строит описание API в формате OpenAPI 3.1 прямо из Zod-схем `@prism/shared`. Документацию не надо писать отдельно и синхронизировать руками: схема, по которой API проверяет запрос, и схема в документации — один и тот же объект.

## Как работает

1. В `@prism/shared` Zod расширен через `extendZodWithOpenApi`, поэтому у схем есть метод `.openapi(...)`: имя компонента (`"HealthResponse"`) и примеры значений.
2. `buildOpenApiDocument()` создаёт `OpenAPIRegistry` и регистрирует в нём:
   - схемы безопасности: `bearerAuth` (access JWT в заголовке `Authorization`) и `refreshCookie` (cookie `prism_rt`);
   - общую схему ошибки `ErrorResponse`;
   - пути: метод, URL, тег, описание, ответы со ссылками на Zod-схемы.
3. `OpenApiGeneratorV31` превращает реестр в JSON-документ.
4. `mountSwagger(app)` отдаёт документ по `/api/docs.json`, а интерактивный Swagger UI — по `/api/docs`.

Пути сгруппированы функциями `register<Группа>Paths(registry)`. Каждая следующая фаза добавляет свою группу (авторизация, анализы, правила…).

## Генерация файла

```bash
npm run openapi
```

`scripts/generate-openapi.js` пишет `apps/api/openapi.json`. Если генерация бросила ошибку (например, схема не сериализуется), скрипт завершается с кодом 1, и CI это поймает. Файл в `.gitignore`: он всегда собирается из кода.

`openapi.js` не импортирует `env.js`, поэтому `npm run openapi` работает без `.env` и без базы, в том числе в CI.

## Swagger и helmet

Helmet ставит заголовок Content-Security-Policy. Swagger UI загружает свои скрипты и стили с того же адреса (`/api/docs/swagger-ui-init.js`), поэтому политика `script-src 'self'` ему подходит. Директива `upgrade-insecure-requests` отключена: локально API работает по `http://localhost`, и браузер пытался бы загрузить ресурсы Swagger по https. В production HTTPS обеспечивает Caddy.
