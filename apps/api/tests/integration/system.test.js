import request from "supertest"
import { afterEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { APP_VERSION } from "../../src/config/version.js"

const initialFlags = { ...flags }

afterEach(() => {
  Object.assign(flags, initialFlags)
})

describe("GET /api/health", () => {
  it("отвечает 200 со статусом, версией и аптаймом", async () => {
    const res = await request(app).get("/api/health")
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      status: "ok",
      version: APP_VERSION,
      uptimeSeconds: expect.any(Number)
    })
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("возвращает переданный клиентом X-Request-Id", async () => {
    const res = await request(app).get("/api/health").set("X-Request-Id", "trace-abc-123")
    expect(res.headers["x-request-id"]).toBe("trace-abc-123")
  })
})

describe("GET /api/ready", () => {
  it("отвечает 200, когда база доступна, а Redis не нужен", async () => {
    const res = await request(app).get("/api/ready")
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: "ready", db: "ok", redis: "disabled" })
  })

  it("отвечает 503, когда база недоступна", async () => {
    const original = prisma.$queryRaw
    prisma.$queryRaw = () => Promise.reject(new Error("Can't reach database server"))
    let res
    try {
      res = await request(app).get("/api/ready")
    } finally {
      prisma.$queryRaw = original
    }
    expect(res.status).toBe(503)
    expect(res.body).toEqual({ status: "not_ready", db: "down", redis: "disabled" })
  })
})

describe("GET /api/config", () => {
  it("отдаёт публичные флаги, режим GitHub и версию", async () => {
    const res = await request(app).get("/api/config")
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      flags: {
        AUTH_REFRESH: true,
        GITHUB_APP: false,
        QUEUE_ENABLED: false,
        LLM_ENABLED: true,
        CHECK_RUNS: false,
        METRICS_ENABLED: true,
        DEMO_MODE: false
      },
      githubMode: "fixtures",
      version: APP_VERSION,
      demoMode: false,
      appSlug: null
    })
  })

  it("показывает изменённый флаг", async () => {
    flags.demoMode = true
    const res = await request(app).get("/api/config")
    expect(res.body.flags.DEMO_MODE).toBe(true)
    expect(res.body.demoMode).toBe(true)
  })
})

describe("ошибки", () => {
  it("неизвестный маршрут — 404 в едином формате с requestId", async () => {
    const res = await request(app).get("/api/nope")
    expect(res.status).toBe(404)
    expect(res.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Маршрут GET /api/nope не найден",
        requestId: res.headers["x-request-id"]
      }
    })
  })

  it("битый JSON — 400 INVALID_JSON", async () => {
    const res = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{ broken")
    expect(res.status).toBe(400)
    expect(res.body.error).toMatchObject({ code: "INVALID_JSON", requestId: expect.any(String) })
  })

  it("ответы не раскрывают X-Powered-By и содержат заголовки helmet", async () => {
    const res = await request(app).get("/api/health")
    expect(res.headers["x-powered-by"]).toBeUndefined()
    expect(res.headers["x-content-type-options"]).toBe("nosniff")
  })

  it("CORS разрешает только фронтенд и передаёт cookie", async () => {
    const allowed = await request(app).get("/api/health").set("Origin", "http://localhost:5173")
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173")
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true")
    const denied = await request(app).get("/api/health").set("Origin", "http://evil.test")
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined()
  })
})

describe("документация", () => {
  it("/api/docs.json отдаёт OpenAPI 3.1 с путями системы", async () => {
    const res = await request(app).get("/api/docs.json")
    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe("3.1.0")
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining(["/api/health", "/api/ready", "/api/config"])
    )
    expect(res.body.components.securitySchemes).toHaveProperty("bearerAuth")
  })

  it("/api/docs открывает Swagger UI", async () => {
    const res = await request(app).get("/api/docs/")
    expect(res.status).toBe(200)
    expect(res.text).toContain("swagger-ui")
  })
})
