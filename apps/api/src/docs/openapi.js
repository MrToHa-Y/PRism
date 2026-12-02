import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi"
import { configResponse, errorResponse, healthResponse, readyResponse } from "@prism/shared"
import swaggerUi from "swagger-ui-express"
import { APP_VERSION } from "../config/version.js"

const DESCRIPTION = [
  "REST API PRism: объяснимая сортировка входящих пул-реквестов.",
  "",
  "Все ошибки приходят в одном формате `{ error: { code, message, details?, requestId } }`.",
  "Заголовок `X-Request-Id` есть в каждом ответе: по нему запрос находится в логах.",
  "Защищённые эндпоинты требуют `Authorization: Bearer <access JWT>`."
].join("\n")

const TAGS = [{ name: "Система", description: "Живость, готовность и публичная конфигурация" }]

function json(description, schema) {
  return { description, content: { "application/json": { schema } } }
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
    description:
      "Фича-флаги, режим GitHub и версия. Фронтенд прячет функции, чьи флаги выключены.",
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
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(document, { customSiteTitle: "PRism API" })
  )
}
