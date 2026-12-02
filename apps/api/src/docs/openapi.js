import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi"
import {
  changePasswordBody,
  configResponse,
  errorResponse,
  healthResponse,
  idParam,
  loginBody,
  meResponse,
  paginated,
  publicUser,
  readyResponse,
  registerBody,
  tokenResponse,
  updateProfileBody,
  updateRoleBody,
  userAdminItem,
  usersQuery
} from "@prism/shared"
import swaggerUi from "swagger-ui-express"
import { APP_VERSION } from "../config/version.js"

const DESCRIPTION = [
  "REST API PRism: объяснимая сортировка входящих пул-реквестов.",
  "",
  "Все ошибки приходят в одном формате `{ error: { code, message, details?, requestId } }`.",
  "Заголовок `X-Request-Id` есть в каждом ответе: по нему запрос находится в логах.",
  "Защищённые эндпоинты требуют `Authorization: Bearer <access JWT>`."
].join("\n")

const TAGS = [
  { name: "Система", description: "Живость, готовность и публичная конфигурация" },
  { name: "Авторизация", description: "Регистрация, вход, текущий пользователь, пароль" },
  { name: "Пользователи", description: "Профиль и управление ролями" }
]

const ERROR_DESCRIPTIONS = {
  400: "Некорректные данные (VALIDATION_ERROR, INVALID_JSON)",
  401: "Нет токена, токен неверный или истёк (UNAUTHORIZED, TOKEN_EXPIRED)",
  403: "Недостаточно прав (FORBIDDEN)",
  404: "Не найдено (NOT_FOUND)",
  409: "Конфликт с существующими данными",
  429: "Слишком много запросов (RATE_LIMITED), см. заголовок Retry-After"
}

const bearer = [{ bearerAuth: [] }]

const usersListResponse = paginated(userAdminItem, "UsersListResponse")

function json(description, schema) {
  return { description, content: { "application/json": { schema } } }
}

function errors(descriptions) {
  return Object.fromEntries(
    Object.entries(descriptions).map(([status, description]) => [
      status,
      json(description ?? ERROR_DESCRIPTIONS[status], errorResponse)
    ])
  )
}

function body(schema) {
  return { body: { content: { "application/json": { schema } } } }
}

function registerAuthPaths(registry) {
  registry.registerPath({
    method: "post",
    path: "/api/auth/register",
    tags: ["Авторизация"],
    summary: "Регистрация",
    description:
      "Создаёт пользователя с ролью USER. Поле role в теле не принимается: лишние поля дают 400. Токен не выдаётся, после регистрации нужен вход. Лимит: 5 регистраций в час с одного IP.",
    request: body(registerBody),
    responses: {
      201: json("Пользователь создан", publicUser),
      ...errors({ 400: null, 409: "Email уже зарегистрирован (EMAIL_TAKEN)", 429: null })
    }
  })
  registry.registerPath({
    method: "post",
    path: "/api/auth/login",
    tags: ["Авторизация"],
    summary: "Вход",
    description:
      "Проверяет email и пароль и выдаёт access JWT. Неверный пароль и несуществующий email дают одинаковый ответ. Лимит: 10 попыток за 15 минут на пару IP + email.",
    request: body(loginBody),
    responses: {
      200: json("Токен и пользователь", tokenResponse),
      ...errors({ 400: null, 401: "Неверный email или пароль (INVALID_CREDENTIALS)", 429: null })
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/auth/me",
    tags: ["Авторизация"],
    summary: "Текущий пользователь",
    security: bearer,
    responses: { 200: json("Пользователь из токена", meResponse), ...errors({ 401: null }) }
  })
  registry.registerPath({
    method: "patch",
    path: "/api/auth/password",
    tags: ["Авторизация"],
    summary: "Смена пароля",
    description: "Требует текущий пароль. Новый пароль должен отличаться от текущего.",
    security: bearer,
    request: body(changePasswordBody),
    responses: {
      204: { description: "Пароль изменён" },
      ...errors({
        400: "Некорректные данные или неверный текущий пароль (INVALID_CREDENTIALS)",
        401: null
      })
    }
  })
}

function registerUsersPaths(registry) {
  registry.registerPath({
    method: "get",
    path: "/api/users",
    tags: ["Пользователи"],
    summary: "Список пользователей (admin)",
    description: "Поиск по email и имени (q), фильтр по роли, пагинация. passwordHash не отдаётся.",
    security: bearer,
    request: { query: usersQuery },
    responses: {
      200: json("Страница пользователей", usersListResponse),
      ...errors({ 400: null, 401: null, 403: null })
    }
  })
  registry.registerPath({
    method: "patch",
    path: "/api/users/me",
    tags: ["Пользователи"],
    summary: "Изменить своё имя",
    security: bearer,
    request: body(updateProfileBody),
    responses: {
      200: json("Обновлённый пользователь", publicUser),
      ...errors({ 400: null, 401: null })
    }
  })
  registry.registerPath({
    method: "patch",
    path: "/api/users/{id}/role",
    tags: ["Пользователи"],
    summary: "Сменить роль (admin)",
    description:
      "Свою роль изменить нельзя (CANNOT_CHANGE_OWN_ROLE). Новая роль действует со следующего access-токена.",
    security: bearer,
    request: { params: idParam, ...body(updateRoleBody) },
    responses: {
      200: json("Обновлённый пользователь", publicUser),
      ...errors({
        400: null,
        401: null,
        403: null,
        404: "Пользователь не найден (NOT_FOUND)",
        409: "Попытка изменить свою роль (CANNOT_CHANGE_OWN_ROLE)"
      })
    }
  })
}

function registerSystemPaths(registry) {
  registry.registerPath({
    method: "get",
    path: "/api/health",
    tags: ["Система"],
    summary: "Процесс жив",
    description:
      "Отвечает 200, пока процесс работает, даже если база недоступна. Используется healthcheck Docker.",
    responses: { 200: json("Процесс работает", healthResponse) }
  })
  registry.registerPath({
    method: "get",
    path: "/api/ready",
    tags: ["Система"],
    summary: "Готовность принимать запросы",
    description:
      "Проверяет PostgreSQL (`SELECT 1`) и Redis, если он нужен очереди, с таймаутом 2 с.",
    responses: {
      200: json("База и Redis отвечают", readyResponse),
      503: json("База или обязательный Redis недоступны", readyResponse)
    }
  })
  registry.registerPath({
    method: "get",
    path: "/api/config",
    tags: ["Система"],
    summary: "Публичная конфигурация",
    description: "Фича-флаги, режим GitHub и версия. Фронтенд прячет функции, чьи флаги выключены.",
    responses: { 200: json("Конфигурация", configResponse) }
  })
}

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry()
  registry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT"
  })
  registry.registerComponent("securitySchemes", "refreshCookie", {
    type: "apiKey",
    in: "cookie",
    name: "prism_rt"
  })
  registry.register("ErrorResponse", errorResponse)
  registerSystemPaths(registry)
  registerAuthPaths(registry)
  registerUsersPaths(registry)
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: { title: "PRism API", version: APP_VERSION, description: DESCRIPTION },
    servers: [{ url: "/" }],
    tags: TAGS
  })
}

export function mountSwagger(app) {
  const document = buildOpenApiDocument()
  app.get("/api/docs.json", (_req, res) => {
    res.json(document)
  })
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(document, { customSiteTitle: "PRism API" }))
}
