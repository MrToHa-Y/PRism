import { systemStatusResponse } from "@prism/shared"
import request from "supertest"
import { afterEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { APP_VERSION, ENGINE_VERSION } from "../../src/config/version.js"
import {
  recordRateLimit,
  resetRateLimitSnapshot
} from "../../src/integrations/github/rate-limit.js"
import { tryConsume } from "../../src/integrations/llm/budget.js"
import {
  llmMetricStatus,
  recordGithubError,
  recordWebhook,
  resetMetrics
} from "../../src/metrics/prometheus.js"
import { failedLastHour } from "../../src/services/system.service.js"
import { logDelivery, resetWebhookMemory } from "../../src/services/webhook.service.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const initialFlags = { ...flags }

afterEach(() => {
  Object.assign(flags, initialFlags)
  resetRateLimitSnapshot()
  resetWebhookMemory()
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

describe("GET /api/system/status", () => {
  async function adminAuth() {
    const admin = await createAdmin()
    return authHeader((await loginAs(app, admin)).accessToken)
  }

  it("без очереди: версии, флаги, БД, Redis disabled, упавшие анализы из базы, вебхуки, LLM", async () => {
    const auth = await adminAuth()
    const user = await createUser()
    const repository = await createRepository(user)
    await createAnalysis(user, repository, { status: "FAILED" })
    await logDelivery({
      deliveryId: "delivery-1",
      event: "pull_request",
      action: "opened",
      repo: "openfield/tinyparse",
      result: "queued",
      status: 202
    })
    await tryConsume({ limit: 20 })

    const res = await request(app).get("/api/system/status").set(auth).expect(200)
    expect(systemStatusResponse.safeParse(res.body).error?.issues ?? []).toEqual([])
    expect(res.body).toMatchObject({
      version: APP_VERSION,
      engineVersion: ENGINE_VERSION,
      githubMode: "fixtures",
      db: "ok",
      redis: "disabled",
      queues: {},
      githubRateLimit: { core: null, search: null },
      llmUsage: { provider: "cached", model: "cached-opinions", today: 1 }
    })
    expect(res.body.failedLastHour).toBe(1)
    expect(res.body.flags.METRICS_ENABLED).toBe(true)
    expect(res.body.webhooks[0]).toMatchObject({
      deliveryId: "delivery-1",
      event: "pull_request",
      action: "opened",
      repo: "openfield/tinyparse",
      result: "queued",
      status: 202,
      at: expect.any(String)
    })
  })

  it("последний известный лимит GitHub", async () => {
    const auth = await adminAuth()
    recordRateLimit(
      {
        "x-ratelimit-limit": "5000",
        "x-ratelimit-remaining": "4812",
        "x-ratelimit-reset": "1764670499"
      },
      "core"
    )
    const res = await request(app).get("/api/system/status").set(auth).expect(200)
    expect(res.body.githubRateLimit.core).toEqual({
      remaining: 4812,
      limit: 5000,
      resetAt: "2025-12-02T10:14:59.000Z"
    })
    expect(res.body.githubRateLimit.search).toBeNull()
  })

  it("failedLastHour без очереди считает только последний час", async () => {
    const user = await createUser()
    const repository = await createRepository(user)
    const now = Date.now()
    await createAnalysis(user, repository, { status: "FAILED" })
    const old = await createAnalysis(user, repository, { status: "FAILED" })
    const twoHoursAgo = new Date(now - 2 * 3600 * 1000)
    await prisma.$executeRaw`UPDATE "Analysis" SET "updatedAt" = ${twoHoursAgo} WHERE id = ${old.id}`
    await createAnalysis(user, repository, { status: "DONE" })
    expect(await failedLastHour(now)).toBe(1)
  })

  it("user → 403, гость → 401", async () => {
    const user = await createUser()
    const auth = authHeader((await loginAs(app, user)).accessToken)
    await request(app).get("/api/system/status").set(auth).expect(403)
    await request(app).get("/api/system/status").expect(401)
  })
})

describe("GET /metrics", () => {
  it("отдаёт метрики из 3.15.4 в формате Prometheus", async () => {
    resetMetrics()
    await request(app).get("/api/health").expect(200)
    await request(app).get("/api/rules/1").expect(200)
    await request(app).get("/api/nope").expect(404)
    const user = await createUser()
    const auth = authHeader((await loginAs(app, user)).accessToken)
    await request(app)
      .post("/api/analyses")
      .set(auth)
      .send({ prUrl: "https://github.com/openfield/tinyparse/pull/427" })
      .expect(201)
    recordGithubError({ code: "GITHUB_RATE_LIMITED", status: 429 })
    recordGithubError({ code: "PR_NOT_FOUND", status: 404 })
    recordGithubError({ code: "GITHUB_UNAVAILABLE", status: 502 })
    recordGithubError({ code: "SOMETHING_ELSE", status: 500 })
    recordWebhook("invalid_signature")

    const res = await request(app).get("/metrics").expect(200)
    expect(res.headers["content-type"]).toContain("text/plain")
    const text = res.text
    for (const name of [
      "http_request_duration_seconds",
      "prism_analyses_total",
      "prism_analysis_duration_seconds",
      "prism_queue_jobs",
      "prism_github_errors_total",
      "prism_llm_requests_total",
      "prism_webhooks_total",
      "process_cpu_user_seconds_total",
      "nodejs_eventloop_lag_seconds"
    ]) {
      expect(text, name).toContain(`# TYPE ${name}`)
    }
    expect(text).toContain(
      'http_request_duration_seconds_count{method="GET",route="/api/health",status="200"} 1'
    )
    expect(text).toContain(
      'http_request_duration_seconds_count{method="GET",route="/api/rules/:id",status="200"} 1'
    )
    expect(text).toContain(
      'http_request_duration_seconds_count{method="GET",route="unmatched",status="404"} 1'
    )
    expect(text).not.toContain('route="/api/rules/1"')
    expect(text).toContain('prism_analyses_total{verdict="SLOP",trigger="MANUAL"} 1')
    expect(text).toContain('prism_analysis_duration_seconds_count{trigger="MANUAL"} 1')
    expect(text).toContain('prism_llm_requests_total{status="cached"} 1')
    expect(text).toContain('prism_github_errors_total{kind="rate_limited"} 1')
    expect(text).toContain('prism_github_errors_total{kind="not_found"} 1')
    expect(text).toContain('prism_github_errors_total{kind="unavailable"} 1')
    expect(text).toContain('prism_webhooks_total{result="invalid_signature"} 1')
  })

  it("исходы LLM: done, cached, failed, limited; незавершённые не считаются", () => {
    expect(llmMetricStatus({ llmStatus: "DONE", llmOpinion: { cached: false } })).toBe("done")
    expect(llmMetricStatus({ llmStatus: "DONE", llmOpinion: { cached: true } })).toBe("cached")
    expect(llmMetricStatus({ llmStatus: "FAILED" })).toBe("failed")
    expect(llmMetricStatus({ llmStatus: "LIMITED" })).toBe("limited")
    expect(llmMetricStatus({ llmStatus: "PENDING" })).toBeNull()
    expect(llmMetricStatus({ llmStatus: "DISABLED" })).toBeNull()
    expect(llmMetricStatus(null)).toBeNull()
  })

  it("METRICS_ENABLED=false → 404", async () => {
    flags.metrics = false
    const res = await request(app).get("/metrics").expect(404)
    expect(res.body.error.code).toBe("NOT_FOUND")
  })
})
