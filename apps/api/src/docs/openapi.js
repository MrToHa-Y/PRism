import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi"
import {
  changePasswordBody,
  configResponse,
  errorResponse,
  familyIdParam,
  healthResponse,
  idParam,
  loginBody,
  meResponse,
  paginated,
  publicUser,
  readyResponse,
  registerBody,
  sessionItem,
  tokenResponse,
  updateProfileBody,
  updateRoleBody,
  userAdminItem,
  usersQuery
} from "@prism/shared"
import swaggerUi from "swagger-ui-express"
import { APP_VERSION } from "../config/version.js"
import { bearer, body, errors, json } from "./helpers.js"
import { registerAnalysesPaths, registerStreamPaths } from "./paths/analyses.js"
import { registerGithubPaths } from "./paths/github.js"
import { registerInsightsPaths } from "./paths/insights.js"
import {
  registerDemoPaths,
  registerRulesPaths,
  registerStatsPaths,
  registerTrustPaths
} from "./paths/catalog.js"
import { registerRepositoriesPaths } from "./paths/repositories.js"

const DESCRIPTION = [
  "REST API PRism: объяснимая сортировка входящих пул-реквестов.",
  "",
  "Все ошибки приходят в одном формате `{ error: { code, message, details?, requestId } }`.",
  "Заголовок `X-Request-Id` есть в каждом ответе: по нему запрос находится в логах.",
  "Защищённые эндпоинты требуют `Authorization: Bearer <access JWT>`."
].join("\n")

const TAGS = [
  { name: "Система", description: "Живость, готовность, конфигурация, состояние и метрики" },
  { name: "Авторизация", description: "Регистрация, вход, текущий пользователь, пароль" },
  { name: "Пользователи", description: "Профиль и управление ролями" },
  { name: "Анализы", description: "Анализ PR, отчёт, решение мейнтейнера, история, комментарий" },
  { name: "Живой статус", description: "Билеты и потоки Server-Sent Events (только с очередью)" },
  { name: "Репозитории", description: "Подключённые репозитории и их пороги" },
  { name: "Правила", description: "Открытый каталог правил и настройка весов" },
  { name: "Доверие", description: "Списки VOUCHED и DENOUNCED (admin)" },
  { name: "Статистика", description: "Сводка, тренды, точность правил, профиль автора, поиск" },
  { name: "Аудит", description: "Журнал изменений и событий безопасности (admin)" },
  { name: "Демо", description: "Эталонные отчёты без входа" },
  { name: "GitHub App", description: "Установка приложения и приём вебхуков (GITHUB_APP=true)" }
]

const usersListResponse = paginated(userAdminItem, "UsersListResponse")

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
      "Проверяет email и пароль и выдаёт access JWT (15 минут). При AUTH_REFRESH=true дополнительно ставит httpOnly-cookie prism_rt с refresh-токеном новой сессии (30 дней, Path=/api/auth, SameSite=Strict); при AUTH_REFRESH=false cookie нет, а access живёт 1 час. Неверный пароль и несуществующий email дают одинаковый ответ. Лимит: 10 попыток за 15 минут на пару IP + email.",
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
    description:
      "Требует текущий пароль. Новый пароль должен отличаться от текущего. После смены отзываются все сессии, кроме текущей (её определяет cookie prism_rt), в аудит пишется auth.password_change.",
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

  const cookie = [{ refreshCookie: [] }]
  const sessionsTag = { tags: ["Авторизация"] }
  const flagOff = "Сессии выключены (FEATURE_DISABLED, AUTH_REFRESH=false)"
  const badOrigin = "Заголовок Origin или Referer не совпадает с CORS_ORIGIN (BAD_ORIGIN)"
  registry.registerPath({
    ...sessionsTag,
    method: "post",
    path: "/api/auth/refresh",
    summary: "Обновить access по refresh-cookie",
    description:
      "Принимает cookie prism_rt, помечает её использованной и выдаёт новый access и новую cookie той же сессии (ротация). Повтор уже использованной cookie считается кражей: отзывается вся сессия, пишется аудит auth.token_reuse, ответ 401 TOKEN_REUSE. Исключение — окно 10 секунд для второй вкладки: если преемник ещё не использован, ответ 401 TOKEN_INVALID без отзыва и без очистки cookie. Access-токен не нужен, но обязателен Origin сайта (защита от CSRF).",
    security: cookie,
    responses: {
      200: json("Новый access и Set-Cookie нового refresh", tokenResponse),
      ...errors({
        401: "Нет cookie, она неизвестна или истекла (TOKEN_INVALID), либо повторное использование (TOKEN_REUSE)",
        403: badOrigin,
        404: flagOff
      })
    }
  })
  registry.registerPath({
    ...sessionsTag,
    method: "post",
    path: "/api/auth/logout",
    summary: "Выйти на этом устройстве",
    description:
      "Отзывает сессию, к которой относится cookie prism_rt, и очищает cookie. Без cookie тоже отвечает 204. Нужен Origin сайта.",
    security: cookie,
    responses: {
      204: { description: "Сессия завершена, cookie очищена" },
      ...errors({ 403: badOrigin, 404: flagOff })
    }
  })
  registry.registerPath({
    ...sessionsTag,
    method: "post",
    path: "/api/auth/logout-all",
    summary: "Выйти на всех устройствах",
    description:
      "Отзывает все сессии пользователя и очищает cookie, аудит auth.logout_all. Уже выданные access-токены доживают свои 15 минут: requireAuth не ходит в базу.",
    security: bearer,
    responses: {
      204: { description: "Все сессии завершены" },
      ...errors({ 401: null, 404: flagOff })
    }
  })
  registry.registerPath({
    ...sessionsTag,
    method: "get",
    path: "/api/auth/sessions",
    summary: "Активные сессии",
    description:
      "По одной строке на устройство (семью refresh-токенов): браузер, IP с замаскированным последним октетом, когда вошли, когда последний раз обновлялись, current — эта ли сессия сейчас (по cookie).",
    security: bearer,
    responses: {
      200: json("Список сессий", sessionItem.array()),
      ...errors({ 401: null, 404: flagOff })
    }
  })
  registry.registerPath({
    ...sessionsTag,
    method: "delete",
    path: "/api/auth/sessions/{familyId}",
    summary: "Завершить сессию",
    description: "Отзывает одну сессию по familyId из списка. Чужая сессия — 403.",
    security: bearer,
    request: { params: familyIdParam },
    responses: {
      204: { description: "Сессия завершена" },
      ...errors({
        400: null,
        401: null,
        403: "Сессия другого пользователя (FORBIDDEN)",
        404: "Сессия не найдена (NOT_FOUND) или сессии выключены (FEATURE_DISABLED)"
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
  registerAnalysesPaths(registry)
  registerStreamPaths(registry)
  registerRepositoriesPaths(registry)
  registerRulesPaths(registry)
  registerTrustPaths(registry)
  registerStatsPaths(registry)
  registerInsightsPaths(registry)
  registerDemoPaths(registry)
  registerGithubPaths(registry)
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
